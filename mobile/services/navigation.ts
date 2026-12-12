import { router } from 'expo-router';
import { useSession, type MapTarget } from '../stores/session';

export function openMap(target: MapTarget) {
  useSession.setState({ mapTarget: target });
  router.navigate('/map');
}

export function openMenu(vendorId: string) {
  router.push({ pathname: '/food/[vendorId]', params: { vendorId } });
}

/** Emergency mode on the map: exit routes from where you are, medics, police, fire crews and stewards. */
export function openEmergencyMap() {
  useSession.setState({ emergency: true, mapTarget: null });
  router.navigate('/map');
}
