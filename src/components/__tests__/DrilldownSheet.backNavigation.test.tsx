/**
 * Back from a drill-down pane goes back ONE step (defect tend-20261212-3).
 * Canonical, app-agnostic — synced by `sync.mjs drilldown`; do not fork.
 *
 * A pane is drawn over its host screen and the navigator can't see it, so a
 * swipe back used to pop the host: out of a person's Notes and onto the People
 * tab. These pin the three things that keep every kind of "back" to one step.
 */

import React from 'react';
import { BackHandler, Keyboard, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
  isLoaded: () => true,
  loadAsync: () => Promise.resolve(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { DrilldownSheet } from '../DrilldownSheet';
import { shouldClose, trackPane } from '../usePaneBackSwipe';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 59, left: 0, right: 0, bottom: 34 },
};

type Pane = { title: string; visible: boolean; onClose: () => void; covered?: boolean };

function tree(setOptions: jest.Mock, panes: Pane[]) {
  return (
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={METRICS}>
        <NavigationContext.Provider value={{ setOptions } as never}>
          {panes.map((p) => (
            <DrilldownSheet key={p.title} {...p}>
              <Text>{p.title} body</Text>
            </DrilldownSheet>
          ))}
        </NavigationContext.Provider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** React Native's own rule: last registered first, stop at the first `true`. */
type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backHandlers: BackListener[] = [];
const pressAndroidBack = () => {
  for (const h of [...backHandlers].reverse()) if ((h as () => unknown)()) return;
};

beforeEach(() => {
  backHandlers = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    backHandlers.push(handler);
    return { remove: () => { backHandlers = backHandlers.filter((h) => h !== handler); } };
  });
});
afterEach(() => jest.restoreAllMocks());

const noop = () => {};

it("turns the host screen's own swipe-back off while a pane is open, and on again after", async () => {
  const setOptions = jest.fn();
  const view = await render(tree(setOptions, [{ title: 'Notes', visible: false, onClose: noop }]));
  expect(setOptions).not.toHaveBeenCalled();

  await view.rerender(tree(setOptions, [{ title: 'Notes', visible: true, onClose: noop }]));
  expect(setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });

  await view.rerender(tree(setOptions, [{ title: 'Notes', visible: false, onClose: noop }]));
  expect(setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
});

it('keeps the host swipe off until the LAST stacked pane closes', async () => {
  const setOptions = jest.fn();
  const panes = (inner: boolean): Pane[] => [
    { title: 'Dates', visible: true, onClose: noop },
    { title: 'Edit date', visible: inner, onClose: noop },
  ];
  const view = await render(tree(setOptions, panes(true)));
  await view.rerender(tree(setOptions, panes(false)));
  expect(setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
});

it('Android back closes only the top pane, even after the outer one re-rendered', async () => {
  const outer = jest.fn();
  const inner = jest.fn();
  // The outer pane's onClose is a new function on every render, as it is for real
  // callers. Re-subscribing on that used to move it ahead of the inner pane.
  const panes = (): Pane[] => [
    { title: 'Dates', visible: true, covered: true, onClose: () => outer() },
    { title: 'Edit date', visible: true, onClose: inner },
  ];
  const view = await render(tree(jest.fn(), panes()));
  await view.rerender(tree(jest.fn(), panes()));

  await act(async () => pressAndroidBack());
  expect(inner).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
});

it('screen readers see only the top pane of a stack', async () => {
  await render(
    tree(jest.fn(), [
      { title: 'Dates', visible: true, covered: true, onClose: noop },
      { title: 'Edit date', visible: true, onClose: noop },
    ])
  );
  expect(screen.getByRole('header', { name: 'Edit date' })).toBeTruthy();
  expect(screen.queryByRole('header', { name: 'Dates' })).toBeNull();
});

it('puts the keyboard away when a pane opens and when it closes', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const pane = (visible: boolean) => [{ title: 'Notes', visible, onClose: noop }];
  const view = await render(tree(jest.fn(), pane(false)));
  expect(dismiss).not.toHaveBeenCalled(); // a closed pane leaves the host's field alone
  await view.rerender(tree(jest.fn(), pane(true)));
  expect(dismiss).toHaveBeenCalledTimes(1);
  await view.rerender(tree(jest.fn(), pane(false)));
  expect(dismiss).toHaveBeenCalledTimes(2);
});

describe('letting go of a swipe', () => {
  it('closes past a third of the width, or on a quick flick', () => {
    expect(shouldClose(200, 0, 390)).toBe(true);
    expect(shouldClose(40, 900, 390)).toBe(true);
  });
  it('stays open on a small drag, or when flicked back', () => {
    expect(shouldClose(40, 100, 390)).toBe(false);
    expect(shouldClose(300, -900, 390)).toBe(false);
  });
});

it('never drops the open-pane count below zero', () => {
  const host = { setOptions: jest.fn() };
  trackPane(host, -1);
  trackPane(host, 1);
  expect(host.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
});
