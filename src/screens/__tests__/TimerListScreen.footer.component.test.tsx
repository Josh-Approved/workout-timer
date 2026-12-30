/**
 * The Support / Send feedback footer rests at the BOTTOM of a short timer list
 * (ticket fleet-list-footer-pin).
 *
 * With one or two timers the footer sat right under the last card, and the
 * create button — lifted by the measured footer height — hung mid-screen with
 * it. The footer holder carries `marginTop: 'auto'` and the list's content
 * container `flexGrow: 1`, which reads like it should pin the footer, but a
 * FlatList wraps `ListFooterComponent` in its OWN cell: the auto margin is
 * inside that cell, which is only as tall as the footer, so it has nothing to
 * push against. The cell itself has to grow into the leftover height and pin
 * its content to the end — `ListFooterComponentStyle={{ flexGrow: 1,
 * justifyContent: 'flex-end' }}`, the fix proven in home-maintenance
 * (home-maintenance-20261129-2).
 *
 * Real screen, real SortableList, real reorderable list, real footer: the
 * assertion walks up from the Support button looking for the cell style that
 * does the pinning. Layout itself is only observable on a device; the style
 * that produces it is observable here.
 */

import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// Reanimated's worklet runtime has no jest host; its official mock stands in
// (same preamble as TimerListScreen.scroll.regression.test.tsx).
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Reanimated 4.7's mock loads its native initializer, which hands the jest
// stand-in module a CSS event handler it refuses (it throws on import).
jest.mock('react-native-reanimated/src/initializers', () => ({
  initializeReanimatedModule: () => {},
}));
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useReducedMotion: () => false,
  useComposedEventHandler: () => () => {},
  useAnimatedRef: () => {
    const ref = require('react').useRef(null);
    if (!ref.current) {
      const cb: any = (v: unknown) => { cb.current = v; };
      cb.current = null;
      ref.current = cb;
    }
    return ref.current;
  },
}));
jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  isLoaded: () => true,
  loadAsync: () => Promise.resolve(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('../../feedback/FeedbackProvider', () => ({ useFeedback: () => ({ open: jest.fn() }) }));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
// One timer: the short list where the footer used to ride up under the card.
jest.mock('../../storage/storage', () => ({
  loadTimers: () =>
    Promise.resolve([
      {
        id: 'qa-tabata',
        name: 'Standard Tabata',
        initialCountdown: 10,
        warmUp: 0,
        exercise: 20,
        rest: 10,
        sets: 8,
        recovery: 0,
        cycles: 1,
        coolDown: 60,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ]),
  saveTimers: () => Promise.resolve(),
}));

import { StyleSheet } from 'react-native';
import TimerListScreen from '../TimerListScreen';

/** True when some ancestor of the footer grows into the leftover height and
 *  pins its content to the end — the only way a FlatList footer reaches the
 *  bottom of a short list. Mirrors home-maintenance's footerPinnedToBottom. */
function footerPinnedToBottom(el: { parent: unknown; props: { style?: unknown } } | null): boolean {
  for (let n = el; n; n = n.parent as typeof el) {
    const st = (StyleSheet.flatten(n.props?.style as never) ?? {}) as Record<string, unknown>;
    if (st.flexGrow === 1 && st.justifyContent === 'flex-end') return true;
  }
  return false;
}

describe('TimerListScreen footer', () => {
  it('keeps the support footer at the bottom when only one timer is listed', async () => {
    const navigation = { navigate: jest.fn() };
    await render(
      <GestureHandlerRootView>
        <SafeAreaProvider initialMetrics={METRICS}>
          <TimerListScreen
            navigation={navigation as any}
            route={{ key: 'TimerList', name: 'TimerList' } as any}
          />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
    await screen.findByText('Standard Tabata');

    expect(footerPinnedToBottom(screen.getByRole('button', { name: 'Support' }) as never)).toBe(true);
  });
});
