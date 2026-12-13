/**
 * Canonical, app-agnostic — synced by `sync.mjs drilldown`; do not fork.
 *
 * The focused editor a DrilldownRow opens — one dimension, one pane. The pane
 * is SELF-CONTAINED in the presenting screen: it slides in from the right and
 * covers the screen while the hub stays mounted beneath, so it behaves
 * identically whether the screen is a plain push or a modal/bottom-sheet
 * presentation. A full-screen Modal must never open on top of a sheet
 * (UX guideline, Josh 2026-07-18) — that's why this is a pane, not a Modal.
 *
 * Placement contract: render it at the SCREEN ROOT — a sibling of the scroll
 * content, directly under the screen's SafeAreaView — never inside a
 * ScrollView (it fills its nearest positioned ancestor). Because the pane is
 * ABSOLUTELY POSITIONED, the parent SafeAreaView's padding never reaches it, so
 * it applies its own — through a native SafeAreaView, never the
 * useSafeAreaInsets() numbers. The hook reports the WINDOW's insets, so inside
 * a modal sheet (which already starts below the status bar) it pushed the
 * pane header ~60pt down the sheet; the native view measures where the pane
 * actually sits (full inset on a pushed screen, none inside a sheet). While a pane is
 * open, give the hub content `accessibilityElementsHidden` +
 * `importantForAccessibility="no-hide-descendants"` so screen readers stay
 * contained.
 *
 * Going back is ALWAYS one step: the header chevron, Android back and the iOS
 * swipe all close this pane and leave the host screen where it was. The swipe
 * half lives in usePaneBackSwipe.ts, because the navigator doesn't know a pane
 * is open and would otherwise pop the whole host screen. Panes can stack (a
 * list pane opens an entry's editor); render the inner one AFTER the outer one,
 * pass the outer one `covered` while the inner is open, and each back step closes
 * only the top.
 *
 * Also exports SheetOption — the standard row for LONG or rich lists
 * (leading elements, detail lines, unbounded sets). Short single-select
 * option sets use OptionChips instead (OptionChips.tsx).
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Animated,
  BackHandler,
  useWindowDimensions,
  AccessibilityInfo,
  Keyboard,
  findNodeHandle,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureDetector } from 'react-native-gesture-handler';
import { Check } from 'lucide-react-native';
import { ScreenHeader } from './ScreenHeader';
import { usePaneBackSwipe } from './usePaneBackSwipe';
import {
  useTheme,
  fontFamily,
  space,
  target,
  type as ty,
  hairline,
  boundedContent,
  type Colors,
} from '../theme';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Optional header action (a confirm button) rendered in the trailing slot. */
  right?: React.ReactNode;
  /** True while another pane is open on top of this one. Screen readers then skip
   *  this one entirely; two sibling "modal" views would each hide the other. */
  covered?: boolean;
  children: React.ReactNode;
};

export function DrilldownSheet({ visible, title, onClose, right, covered = false, children }: Props) {
  const { c } = useTheme();
  const s = makeStyles(c);
  const { width } = useWindowDimensions();
  /** Stays mounted through the exit slide; 0 = in place, 1 = offscreen right. */
  const [rendered, setRendered] = useState(visible);
  const x = useRef(new Animated.Value(visible ? 0 : 1)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // The keyboard belongs to the surface that raised it. Opening a pane puts away
  // one left up by the host (it would cover the pane), and closing puts away the
  // pane's own. On opening this runs BEFORE the children mount, so a field with
  // autoFocus still gets its keyboard.
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (wasVisible.current !== visible) Keyboard.dismiss();
    wasVisible.current = visible;
  }, [visible]);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      if (reduceMotion) {
        x.setValue(0);
        return;
      }
      Animated.timing(x, { toValue: 0, duration: 240, useNativeDriver: true }).start();
    } else {
      if (reduceMotion) {
        x.setValue(1);
        setRendered(false);
        return;
      }
      Animated.timing(x, { toValue: 1, duration: 200, useNativeDriver: true }).start(
        ({ finished }) => {
          if (finished) setRendered(false);
        }
      );
    }
  }, [visible, reduceMotion, x]);

  // A native Modal moves screen-reader focus to the top of its content on
  // present; a custom pane must do that by hand or VoiceOver/TalkBack focus
  // lands on an arbitrary mid-pane element (defect home-maintenance-20260719-1).
  // Focus the title once the slide-in settles.
  const titleRef = useRef<React.ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(() => {
      const tag = findNodeHandle(titleRef.current);
      if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 280);
    return () => clearTimeout(id);
  }, [visible]);

  const backSwipe = usePaneBackSwipe({ visible, width, x, onClose });

  // Hardware back closes the pane, not the screen (parity with the old
  // Modal's onRequestClose). Handlers run last-registered-first, which is what
  // makes a stacked pane close before the one under it, so this subscribes once
  // per opening and reads onClose through a ref: re-subscribing on every new
  // onClose identity would let the outer pane jump the queue.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCloseRef.current();
      return true;
    });
    return () => sub.remove();
  }, [visible]);

  if (!rendered) return null;

  return (
    <GestureDetector gesture={backSwipe}>
      <Animated.View
        style={[
          s.pane,
          {
            transform: [
              { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) },
            ],
          },
        ]}
        accessibilityViewIsModal={!covered}
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      >
        {/* Bottom is left to the children's scroll padding, matching the
            screens' edges={['top','left','right']} convention. */}
        <SafeAreaView style={s.paneInner} edges={['top', 'left', 'right']}>
          <ScreenHeader title={title} onBack={onClose} right={right} titleRef={titleRef} />
          {children}
        </SafeAreaView>
      </Animated.View>
    </GestureDetector>
  );
}

type OptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Optional leading element (a category dot). */
  leading?: React.ReactNode;
  /** Optional second line under the label. */
  detail?: string;
};

export function SheetOption({ label, selected, onPress, leading, detail }: OptionProps) {
  const { c } = useTheme();
  const s = makeStyles(c);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [s.option, pressed && s.pressed]}
    >
      {leading}
      <View style={s.optionText}>
        <Text style={[s.optionLabel, selected && s.optionLabelSelected]}>{label}</Text>
        {detail ? <Text style={s.optionDetail}>{detail}</Text> : null}
      </View>
      {selected ? <Check size={20} color={c.fg} strokeWidth={2} /> : null}
    </Pressable>
  );
}

function makeStyles(c: Colors) {
  return StyleSheet.create({
    pressed: { opacity: 0.6 },
    pane: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: c.bg,
      zIndex: 10,
      elevation: 10,
    },
    paneInner: { flex: 1 },
    option: {
      ...boundedContent,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.s4,
      minHeight: target.min + 6,
      paddingHorizontal: space.s6,
      borderBottomWidth: hairline,
      borderBottomColor: c.hairline,
    },
    optionText: { flex: 1, paddingVertical: space.s3, gap: 2 },
    optionLabel: { ...ty.base, fontFamily: fontFamily.sans, color: c.fg },
    optionLabelSelected: { fontFamily: fontFamily.sansSemibold },
    optionDetail: { ...ty.sm, fontFamily: fontFamily.sans, color: c.fgMuted },
  });
}
