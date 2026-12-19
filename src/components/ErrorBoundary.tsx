import { Component, ErrorInfo, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { reportBoundaryError } from '../lib/crashlytics';
import { fonts, useTheme } from '../theme';
import { Text } from './AppText';
import { Button } from './Button';

type Props = { children: ReactNode };
type State = { failed: boolean };

/** Global error boundary: reports render crashes to Crashlytics and shows a calm recovery screen instead of a white screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    reportBoundaryError(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <Fallback onRetry={() => this.setState({ failed: false })} />;
  }
}

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]} accessibilityRole="alert">
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Something went wrong</Text>
      <Text style={[styles.body, { color: colors.text2 }]}>Klenzer hit an unexpected problem. Your photos were not touched. Try again.</Text>
      <Button label="Try again" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 28, textAlign: 'center' },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlign: 'center', maxWidth: 340 },
});
