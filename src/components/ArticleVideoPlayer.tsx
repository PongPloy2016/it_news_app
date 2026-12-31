import { useState } from 'react';
import { ActivityIndicator, Linking, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { sanitizeVideoUrl } from '../utils/content';

interface Props {
  videoUrl: string;
  autoPlay?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ArticleVideoPlayer({ videoUrl, autoPlay = false, style }: Props) {
  const [isLoading, setIsLoading] = useState(true);
  const embedUrl = sanitizeVideoUrl(videoUrl);
  if (!embedUrl) {
    return null;
  }

  const isYouTube = /youtube(?:-nocookie)?\.com|youtu\.be/i.test(embedUrl);
  const isDirectVideo = /\.(?:mp4|webm|m3u8|m4v|mov)(?:\?.*)?$/i.test(embedUrl);

  const finalSrc = isYouTube
    ? `${embedUrl}${embedUrl.includes('?') ? '&' : '?'}playsinline=1&rel=0&modestbranding=1&enablejsapi=1&origin=https://www.youtube.com${autoPlay ? '&autoplay=1' : ''}`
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
              src="${finalSrc}"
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

  return (
    <View style={[styles.playerWrapper, style]}>
      <WebView
        originWhitelist={['*']}
        source={{
          html: htmlContent,
          baseUrl: isYouTube ? 'https://www.youtube.com' : undefined,
        }}
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        thirdPartyCookiesEnabled
        onLoadEnd={() => setIsLoading(false)}
        userAgent="Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36"
        style={styles.webView}
        scrollEnabled={false}
        bounces={false}
        onShouldStartLoadWithRequest={(request) => {
          if (
            request.url === 'about:blank' ||
            request.url.startsWith('data:') ||
            request.url.includes('youtube-nocookie.com') ||
            request.url.includes('youtube.com') ||
            request.url.includes('googlevideo.com') ||
            request.url.includes('ytimg.com') ||
            request.url.includes('player.vimeo.com') ||
            request.url.includes('dailymotion.com') ||
            request.url.includes('facebook.com/plugins/video.php') ||
            /\.(?:mp4|webm|m3u8|m4v|mov)(?:\?|$)/i.test(request.url)
          ) {
            return true;
          }
          if (request.url.startsWith('http')) {
            Linking.openURL(request.url).catch(() => {});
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
