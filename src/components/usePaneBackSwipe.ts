/**
 * Canonical, app-agnostic — synced by `sync.mjs drilldown`; do not fork.
 *
 * Makes the iOS swipe-back gesture go back ONE step from a DrilldownSheet.
 *
 * A pane is not a navigation screen: it sits on top of its host screen, and the
 * navigator does not know it is there. So until 2026-12-12 a swipe back from an
 * open pane popped the HOST — swiping out of a person's Notes landed on the
 * People tab instead of on that person (defect tend-20261212-3). Every app with
 * a drill-down had it.
 *
 * Two halves:
 *   1. While any pane is open in a screen, that screen's own swipe-back is off,
 *      so the host can never be popped out from under the pane.
 *      (`usePreventRemove` is NOT the tool: react-native-screens lets the pop
 *      finish and then puts the screen back, which flashes the previous screen.)
 *   2. The pane takes over the gesture and follows the finger, so it feels the
 *      same as any pushed screen.
 *
 * Android needs neither half: its back gesture arrives as a hardware-back
 * event, which DrilldownSheet already turns into "close this pane". The pan is
 * off there so it can't compete with the system's edge gesture.
 *
 * CONTRACT: the host screen must not set `gestureEnabled: false` itself —
 * closing the last pane turns the host's gesture back on.
 */

import { useContext, useEffect, useMemo, useRef } from 'react';
import { Animated, Keyboard, Platform } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { Gesture } from 'react-native-gesture-handler';

/** Past this share of the width, letting go closes the pane. */
const CLOSE_FRACTION = 0.35;
/** A flick this fast (pt/s) closes it from anywhere. */
const CLOSE_VELOCITY = 600;

type Host = { setOptions: (options: object) => void };

/** Open panes per host screen. A pane opened from a pane shares its host, and
 *  only closing the last one hands the gesture back. */
const openPanes = new WeakMap<object, number>();

/** Change a host's open-pane count and set its own swipe-back to match. */
export function trackPane(host: Host, delta: 1 | -1): void {
  const next = Math.max(0, (openPanes.get(host) ?? 0) + delta);
  openPanes.set(host, next);
  host.setOptions({ gestureEnabled: next === 0 });
}

/** Does letting go here close the pane? Pure. */
export function shouldClose(translationX: number, velocityX: number, width: number): boolean {
  if (velocityX < -CLOSE_VELOCITY) return false; // flicked back shut
  return velocityX > CLOSE_VELOCITY || translationX > width * CLOSE_FRACTION;
}

type Params = {
  visible: boolean;
  width: number;
  /** The pane's slide: 0 = in place, 1 = offscreen right. */
  x: Animated.Value;
  onClose: () => void;
};

export function usePaneBackSwipe({ visible, width, x, onClose }: Params) {
  // Read through context, not useNavigation(): a pane rendered outside a
  // navigator (a test, a modal root) simply has no host gesture to manage.
  const navigation = useContext(NavigationContext) as unknown as Host | undefined;

  useEffect(() => {
    if (!visible || !navigation) return;
    trackPane(navigation, 1);
    return () => trackPane(navigation, -1);
  }, [visible, navigation]);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  return useMemo(
    () =>
      Gesture.Pan()
        .withTestId('pane-back-swipe')
        .enabled(Platform.OS === 'ios' && visible)
        .runOnJS(true)
        // Rightward and clearly horizontal only, so it never fights a vertical
        // scroll or a tap inside the pane.
        .activeOffsetX(16)
        .failOffsetX(-10)
        .failOffsetY([-14, 14])
        .onStart(() => Keyboard.dismiss())
        .onUpdate((e) => x.setValue(Math.min(1, Math.max(0, e.translationX / width))))
        .onEnd((e, success) => {
          if (success && shouldClose(e.translationX, e.velocityX, width)) {
            closeRef.current(); // the pane's exit slide carries on from here
            return;
          }
          Animated.timing(x, { toValue: 0, duration: 160, useNativeDriver: true }).start();
        }),
    [visible, width, x]
  );
}
