// Old deep link: the queue reporter now lives in the Crowd tab.
import { Redirect } from 'expo-router';

export default function QueuesRedirect() {
  return <Redirect href="/crowd" />;
}
