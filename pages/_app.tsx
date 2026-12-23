/* pages/_app.tsx */
import type { AppProps } from 'next/app';
import { Merriweather, Inter, JetBrains_Mono } from 'next/font/google';
import ErrorBoundary from '../components/ErrorBoundary';
import '../styles/globals.css';

const merriweather = Merriweather({
  subsets: ['latin'],
  weight: ['700', '900'],
  display: 'swap',
  variable: '--font-merriweather',
  fallback: ['Georgia', 'serif'],
  adjustFontFallback: true,
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  display: 'swap',
  variable: '--font-inter',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'Helvetica Neue', 'Arial', 'sans-serif'],
  adjustFontFallback: true,
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-mono',
  fallback: ['ui-monospace', 'Menlo', 'Consolas', 'monospace'],
  adjustFontFallback: true,
});

export default function App({ Component, pageProps }: AppProps) {
  return (
    <ErrorBoundary>
      <div
        className={`${merriweather.variable} ${inter.variable} ${jetbrainsMono.variable} appFontWrapper`}
      >
        <Component {...pageProps} />
      </div>
    </ErrorBoundary>
  );
}
