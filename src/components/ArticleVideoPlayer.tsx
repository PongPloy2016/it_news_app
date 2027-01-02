import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { sanitizeVideoUrl } from '../utils/content';

// Official YouTube Embedded Player API Client Identity for Android/iOS WebView:
// Must be https://<lowercase-application-id>, NEVER https://www.youtube.com (which triggers Error 152-4).
const APP_EMBED_REFERER = 'https://com.pongploydev.technewsth.app';

interface Props {
  videoUrl: string;
  autoPlay?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ArticleVideoPlayer({ videoUrl, autoPlay = false, style }: Props) {
  const [isLoading, setIsLoading] = useState(true);
  const embedUrl = sanitizeVideoUrl(videoUrl);

  useEffect(() => {
    setIsLoading(true);
  }, [embedUrl]);

  if (!embedUrl) {
    return null;
  }

  const isYouTube = /youtube(?:-nocookie)?\.com|youtu\.be/i.test(embedUrl);
  const isDirectVideo = /\.(?:mp4|webm|m3u8|m4v|mov)(?:\?.*)?$/i.test(embedUrl);

  const youtubeEmbedSrc = isYouTube
    ? `${embedUrl}${embedUrl.includes('?') ? '&' : '?'}playsinline=1&rel=0&widget_referrer=${encodeURIComponent(APP_EMBED_REFERER)}${autoPlay ? '&autoplay=1' : ''}`
    : embedUrl;

  const htmlContent = `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <meta name="referrer" content="strict-origin-when-cross-origin">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        width: 100%;
        height: 100%;
        background-color: #000000;
        overflow: hidden;
      }
      .wrapper {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      iframe, video {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        border: 0;
        object-fit: contain;
      }
    </style>
  </head>
  <body>
    <div class="wrapper">
      ${
        isDirectVideo
          ? `<video src="${embedUrl}" controls playsinline ${autoPlay ? 'autoplay' : ''} style="width:100%;height:100%;object-fit:contain;background:#000;"></video>`
          : `<iframe
              src="${embedUrl}"
              referrerpolicy="strict-origin-when-cross-origin"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowfullscreen>
            </iframe>`
      }
    </div>
  </body>
</html>
`;

  const webViewSource = isYouTube
    ? {
        uri: youtubeEmbedSrc,
        headers: {
          Referer: APP_EMBED_REFERER,
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        },
      }
    : {
        html: htmlContent,
        baseUrl: APP_EMBED_REFERER,
      };

  return (
    <View style={[styles.playerWrapper, style]}>
      <WebView
        originWhitelist={['*']}
        source={webViewSource}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        onLoadEnd={() => setIsLoading(false)}
        style={styles.webView}
        scrollEnabled={false}
        bounces={false}
        onShouldStartLoadWithRequest={(request) => {
          const reqUrl = request.url || '';
          if (
            reqUrl === 'about:blank' ||
            reqUrl.startsWith('data:') ||
            reqUrl.startsWith(APP_EMBED_REFERER)
          ) {
            return true;
          }

          // External YouTube watch/channel links (e.g. tapping YouTube logo) open in the YouTube app
          if (/youtube(?:-nocookie)?\.com\/(?:watch|shorts|channel|@|redirect)|youtu\.be\//i.test(reqUrl)) {
            Linking.openURL(reqUrl).catch(() => {});
            return false;
          }

          if (
            /youtube(?:-nocookie)?\.com\/(?:embed|iframe_api|s\/|api\/)/i.test(reqUrl) ||
            reqUrl.includes('googlevideo.com') ||
            reqUrl.includes('ytimg.com') ||
            reqUrl.includes('player.vimeo.com') ||
            reqUrl.includes('dailymotion.com') ||
            reqUrl.includes('facebook.com/plugins/video.php') ||
            /\.(?:mp4|webm|m3u8|m4v|mov)(?:\?|$)/i.test(reqUrl)
          ) {
            return true;
          }

          if (reqUrl.startsWith('http')) {
            Linking.openURL(reqUrl).catch(() => {});
            return false;
          }
          return true;
        }}
      />
      {isLoading ? (
        <View style={styles.loaderOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  playerWrapper: {
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    borderRadius: 14,
    marginVertical: 12,
    overflow: 'hidden',
    width: '100%',
  },
  webView: {
    backgroundColor: '#000000',
    flex: 1,
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
});
