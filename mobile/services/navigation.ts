import { router } from 'expo-router';
import { useSession, type MapTarget } from '../stores/session';

export function openMap(target: MapTarget) {
  useSession.setState({ mapTarget: target });
  router.navigate('/map');
}

export function openMenu(vendorId: string) {
  router.push({ pathname: '/food/[vendorId]', params: { vendorId } });
}
