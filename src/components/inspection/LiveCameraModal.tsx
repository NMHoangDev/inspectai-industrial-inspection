import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  Camera,
  ImagePlus,
  RefreshCw,
  SwitchCamera,
} from 'lucide-react-native';
import { useI18n } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { RADIUS, TYPOGRAPHY } from '../../theme/tokens';
import { Alert, Button, Dialog } from '../ui';

export interface LiveCameraModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (uri: string) => void;
  onFallbackUpload?: () => void;
}

interface MediaTrackLike {
  stop: () => void;
}

interface MediaStreamLike {
  getTracks: () => MediaTrackLike[];
}

interface HtmlVideoLike {
  srcObject: MediaStreamLike | null;
  videoWidth: number;
  videoHeight: number;
  play?: () => Promise<void>;
}

interface Canvas2DLike {
  drawImage: (
    source: unknown,
    dx: number,
    dy: number,
    dw: number,
    dh: number
  ) => void;
}

interface HtmlCanvasLike {
  width: number;
  height: number;
  getContext: (type: '2d') => Canvas2DLike | null;
  toDataURL: (type?: string, quality?: number) => string;
}

interface WebNavigatorLike {
  mediaDevices?: {
    getUserMedia?: (constraints: unknown) => Promise<MediaStreamLike>;
  };
}

interface WebGlobalLike {
  navigator?: WebNavigatorLike;
  document?: {
    createElement: (tag: string) => unknown;
  };
}

function getWebGlobals(): WebGlobalLike {
  return globalThis as unknown as WebGlobalLike;
}

interface CameraBodyProps {
  onCapture: (uri: string) => void;
  onClose: () => void;
  onFallbackUpload?: () => void;
}

function WebCameraBody({
  onCapture,
  onClose,
  onFallbackUpload,
}: CameraBodyProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const videoRef = useRef<HtmlVideoLike | null>(null);
  const streamRef = useRef<MediaStreamLike | null>(null);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [attemptKey, setAttemptKey] = useState(0);

  const stopTracks = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream) {
      try {
        for (const track of activeStream.getTracks()) {
          track.stop();
        }
      } catch {}
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startStream(): Promise<void> {
      setStatus('loading');
      setErrorMessage('');
      stopTracks();

      const web = getWebGlobals();
      const getUserMedia = web.navigator?.mediaDevices?.getUserMedia;

      if (typeof getUserMedia !== 'function') {
        if (!cancelled) {
          setErrorMessage(t('inspect.cameraUnavailable'));
          setStatus('error');
        }
        return;
      }

      try {
        let stream: MediaStreamLike;
        try {
          stream = await getUserMedia.call(web.navigator?.mediaDevices, {
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await getUserMedia.call(web.navigator?.mediaDevices, {
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          if (typeof videoRef.current.play === 'function') {
            await videoRef.current.play().catch(() => {});
          }
        }
        setStatus('ready');
      } catch (err) {
        if (!cancelled) {
          const detail =
            err instanceof Error && err.message
              ? err.message
              : t('inspect.cameraUnavailable');
          setErrorMessage(
            `Unable to access webcam (${detail}). Use "Upload Photo Instead" or choose a calibrated specimen.`
          );
          setStatus('error');
        }
      }
    }

    void startStream();

    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [attemptKey, stopTracks, t]);

  const handleCaptureFrame = useCallback(() => {
    const video = videoRef.current;
    const web = getWebGlobals();
    if (!video || !web.document) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = web.document.createElement('canvas') as HtmlCanvasLike;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUri = canvas.toDataURL('image/jpeg', 0.86);
    stopTracks();
    onCapture(dataUri);
    onClose();
  }, [onCapture, onClose, stopTracks]);

  const handleFallback = () => {
    stopTracks();
    onClose();
    onFallbackUpload?.();
  };

  return (
    <View style={styles.bodyWrap}>
      {status === 'error' ? (
        <View style={styles.fallbackWrap}>
          <Alert
            variant="warning"
            title="Camera Hardware or Permission Unavailable"
            description={errorMessage}
          />
          <View style={styles.fallbackActions}>
            {onFallbackUpload ? (
              <Button
                variant="default"
                size="md"
                leftIcon={
                  <ImagePlus size={15} color={colors.primaryForeground} />
                }
                onPress={handleFallback}
              >
                Upload Photo Instead
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="md"
              leftIcon={<RefreshCw size={14} color={colors.foreground} />}
              onPress={() => setAttemptKey((k) => k + 1)}
            >
              {t('common.retry')}
            </Button>
          </View>
        </View>
      ) : (
        <>
          <View
            style={[
              styles.viewfinder,
              {
                borderColor: colors.border,
                backgroundColor: '#09090B',
              },
            ]}
          >
            {React.createElement('video', {
              ref: (el: HtmlVideoLike | null) => {
                videoRef.current = el;
                if (el && streamRef.current && el.srcObject !== streamRef.current) {
                  el.srcObject = streamRef.current;
                  void el.play?.().catch(() => {});
                }
              },
              autoPlay: true,
              playsInline: true,
              muted: true,
              style: {
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
              },
            })}

            {/* Optical calibration frame brackets */}
            <View pointerEvents="none" style={styles.reticleOverlay}>
              <View style={[styles.reticleCorner, styles.rcTL]} />
              <View style={[styles.reticleCorner, styles.rcTR]} />
              <View style={[styles.reticleCorner, styles.rcBL]} />
              <View style={[styles.reticleCorner, styles.rcBR]} />
            </View>

            {status === 'loading' ? (
              <View style={styles.loadingMask}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={[TYPOGRAPHY.caption, styles.loadingText]}>
                  Initializing optical camera feed...
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.captureBar}>
            {onFallbackUpload ? (
              <Button
                variant="outline"
                size="md"
                leftIcon={<ImagePlus size={14} color={colors.foreground} />}
                onPress={handleFallback}
              >
                Upload Photo Instead
              </Button>
            ) : null}
            <Button
              variant="default"
              size="md"
              disabled={status !== 'ready'}
              leftIcon={<Camera size={15} color={colors.primaryForeground} />}
              onPress={handleCaptureFrame}
            >
              Capture Frame
            </Button>
          </View>
        </>
      )}
    </View>
  );
}

function NativeCameraBody({
  onCapture,
  onClose,
  onFallbackUpload,
}: CameraBodyProps): React.JSX.Element {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [capturing, setCapturing] = useState(false);
  const cameraRef = useRef<CameraView | null>(null);

  const handleNativeCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
      });
      if (photo?.uri) {
        onCapture(photo.uri);
        onClose();
      }
    } catch {
      // Handled gracefully
    } finally {
      setCapturing(false);
    }
  };

  if (!permission) {
    return (
      <View style={styles.loadingNative}>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={[TYPOGRAPHY.bodySm, { color: colors.mutedForeground }]}>
          Checking camera permissions...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.fallbackWrap}>
        <Alert
          variant="info"
          title="Camera Access Required"
          description="Allow InspectAI to access your device camera to capture macro component frames directly."
        />
        <View style={styles.fallbackActions}>
          <Button
            variant="default"
            size="md"
            leftIcon={<Camera size={15} color={colors.primaryForeground} />}
            onPress={() => {
              void requestPermission();
            }}
          >
            Grant Camera Access
          </Button>
          {onFallbackUpload ? (
            <Button
              variant="outline"
              size="md"
              leftIcon={<ImagePlus size={14} color={colors.foreground} />}
              onPress={() => {
                onClose();
                onFallbackUpload();
              }}
            >
              Upload Photo Instead
            </Button>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.bodyWrap}>
      <View
        style={[
          styles.viewfinder,
          { borderColor: colors.border, backgroundColor: '#09090B' },
        ]}
      >
        <CameraView
          ref={cameraRef}
          facing={facing}
          style={StyleSheet.absoluteFill}
        />

        <View pointerEvents="none" style={styles.reticleOverlay}>
          <View style={[styles.reticleCorner, styles.rcTL]} />
          <View style={[styles.reticleCorner, styles.rcTR]} />
          <View style={[styles.reticleCorner, styles.rcBL]} />
          <View style={[styles.reticleCorner, styles.rcBR]} />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch camera facing"
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          style={styles.flipBtn}
        >
          <SwitchCamera size={16} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={styles.captureBar}>
        {onFallbackUpload ? (
          <Button
            variant="outline"
            size="md"
            leftIcon={<ImagePlus size={14} color={colors.foreground} />}
            onPress={() => {
              onClose();
              onFallbackUpload();
            }}
          >
            Upload Photo Instead
          </Button>
        ) : null}
        <Button
          variant="default"
          size="md"
          loading={capturing}
          leftIcon={<Camera size={15} color={colors.primaryForeground} />}
          onPress={() => {
            void handleNativeCapture();
          }}
        >
          Capture Frame
        </Button>
      </View>
    </View>
  );
}

export function LiveCameraModal({
  open,
  onOpenChange,
  onCapture,
  onFallbackUpload,
}: LiveCameraModalProps): React.JSX.Element {
  const { t } = useI18n();
  const handleClose = useCallback(() => onOpenChange(false), [onOpenChange]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('inspect.captureCamera')}
      description="Align industrial part inside optical reticle brackets and capture a high-contrast frame."
      maxWidth={560}
      footer={
        <Button variant="outline" size="sm" onPress={handleClose}>
          {t('common.close')}
        </Button>
      }
    >
      {open ? (
        Platform.OS === 'web' ? (
          <WebCameraBody
            onCapture={onCapture}
            onClose={handleClose}
            onFallbackUpload={onFallbackUpload}
          />
        ) : (
          <NativeCameraBody
            onCapture={onCapture}
            onClose={handleClose}
            onFallbackUpload={onFallbackUpload}
          />
        )
      ) : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  bodyWrap: {
    gap: 14,
  },
  viewfinder: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  reticleOverlay: {
    ...StyleSheet.absoluteFillObject,
    margin: 18,
  },
  reticleCorner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: 'rgba(255, 255, 255, 0.72)',
  },
  rcTL: {
    top: 0,
    left: 0,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 3,
  },
  rcTR: {
    top: 0,
    right: 0,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 3,
  },
  rcBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 3,
  },
  rcBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 3,
  },
  loadingMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(9, 9, 11, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#E4E4E7',
  },
  loadingNative: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  flipBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(9, 9, 11, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  fallbackWrap: {
    gap: 14,
  },
  fallbackActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
});
