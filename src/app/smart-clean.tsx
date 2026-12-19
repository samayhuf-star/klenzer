import { Redirect } from 'expo-router';

/** Deep link target for the widget's "Clean Now" button: klenzer://smart-clean */
export default function SmartCleanLink() {
  return <Redirect href={{ pathname: '/', params: { action: 'smart-clean' } }} />;
}
