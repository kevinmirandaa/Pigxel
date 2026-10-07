import { useEffect, type ComponentProps } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tabs } from 'expo-router';

import { TabIcon, type TabIconName } from '../icons';
import { Pressable } from '../primitives/Pressable';
import { dropStretch, indicatorLeftAt, nearestTabIndex } from '@/lib/tabDrag';

import { layout, motion, radii } from '../tokens';
import { GlassSurface } from './GlassSurface';

type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>['tabBar']>;
export type FloatingTabBarProps = Parameters<TabBarRenderer>[0];

const TABS: Record<string, { icon: TabIconName; label: string }> = {
  index: { icon: 'wallet', label: 'Cuentas' },
  activity: { icon: 'activity', label: 'Actividad' },
  settings: { icon: 'layers', label: 'Ajustes' },
};

const { width: BAR_W, height: BAR_H, activeWidth: ACTIVE_W } = layout.tabBar;
/** Paso entre pestañas: la seleccionada (85) se desplaza 82 pt por pestaña (0 / 82 / 164). */
const STEP = (BAR_W - ACTIVE_W) / 2;

export interface TabBarViewProps {
  activeIndex: number;
  onPressTab: (index: number) => void;
}

/**
 * Barra de vidrio 249×61 (sin posición absoluta): la usa FloatingTabBar y la galería.
 * La pestaña activa es una "gota" líquida (lente de Liquid Glass): al TOCAR se amplía (crece unos puntos sobre la
 * barra, como la lente de iOS 26) y salta bajo el dedo; al moverse se estira en la dirección del movimiento y se
 * recupera con un resorte flojo (rebota un poco, como líquido); al soltar se asienta en la pestaña más cercana.
 * Sin vibración háptica. La gota es hermana de la cápsula (no hija) para poder crecer fuera de sus bordes, y va
 * entre el vidrio y los íconos, así funciona igual con el vidrio nativo de iOS 26 y con el respaldo dibujado.
 */
export function TabBarView({ activeIndex, onPressTab }: TabBarViewProps) {
  const tabs = Object.values(TABS);
  const count = tabs.length;
  const reduced = useReducedMotion();
  const left = useSharedValue(activeIndex * STEP);
  const target = useSharedValue(activeIndex * STEP);
  const lens = useSharedValue(0); // 0 reposo → 1 dedo encima (amplitud)
  const dragging = useSharedValue(false);
  const moved = useSharedValue(false);

  // Cambio de pestaña desde fuera (toque o navegación): la gota viaja con resorte.
  useEffect(() => {
    if (dragging.get()) return;
    target.set(activeIndex * STEP);
    left.set(reduced ? activeIndex * STEP : withSpring(activeIndex * STEP, motion.dropSpring));
  }, [activeIndex, dragging, left, reduced, target]);

  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onBegin((e) => {
      dragging.set(true);
      moved.set(false);
      const next = indicatorLeftAt(e.x, STEP, ACTIVE_W, count);
      target.set(next);
      left.set(reduced ? next : withSpring(next, motion.dropSpring));
      lens.set(reduced ? 1 : withSpring(1, motion.lensSpring));
    })
    .onUpdate((e) => {
      moved.set(true);
      const next = indicatorLeftAt(e.x, STEP, ACTIVE_W, count);
      target.set(next);
      left.set(reduced ? next : withSpring(next, motion.dragSpring));
    })
    .onFinalize(() => {
      const index = nearestTabIndex(target.get(), STEP, count);
      dragging.set(false);
      target.set(index * STEP);
      left.set(reduced ? index * STEP : withSpring(index * STEP, motion.dropSpring));
      lens.set(reduced ? 0 : withSpring(0, motion.lensReleaseSpring));
      if (moved.get() && index !== activeIndex) runOnJS(onPressTab)(index);
    });

  const drop = useAnimatedStyle(() => {
    const stretch = reduced ? 0 : dropStretch(target.get() - left.get(), STEP);
    const grow = lens.get();
    return {
      transform: [
        { translateX: left.get() },
        { scaleX: (1 + 0.14 * stretch) * (1 + 0.16 * grow) },
        { scaleY: (1 - 0.07 * stretch) * (1 + 0.12 * grow) },
      ],
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false} style={styles.bar}>
        <GlassSurface radius={radii.pill} style={styles.bar} />
        <Animated.View pointerEvents="none" style={[styles.active, drop]}>
          <GlassSurface radius={radii.pill} variant="active" style={styles.fill} />
        </Animated.View>
        {tabs.map((tab, i) => {
          const focused = i === activeIndex;
          return (
            <Pressable
              key={tab.label}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: focused }}
              haptic={false}
              pressScale={false}
              dim={false}
              onPress={() => onPressTab(i)}
              style={[styles.item, { left: i * STEP, width: ACTIVE_W }]}
            >
              <TabIcon name={tab.icon} active={focused} />
            </Pressable>
          );
        })}
      </View>
    </GestureDetector>
  );
}

/**
 * Barra inferior flotante de vidrio (249×61) con 3 pestañas. La pestaña activa es una cápsula de
 * 85×61 con el ícono en negro; las inactivas, en gris `#C1C1C1`. Un solo SVG por ícono (color por prop).
 * Posición: 15 pt sobre el borde inferior (en el Figma, bajo el área del indicador de inicio).
 */
export function FloatingTabBar({ state, navigation }: FloatingTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottom =
    Platform.OS === 'ios' ? layout.tabBar.bottom : Math.max(layout.tabBar.bottom, insets.bottom);
  const visible = state.routes.filter((r) => TABS[r.name]);
  const activeIndex = Math.max(
    0,
    visible.findIndex((r) => r.key === state.routes[state.index]?.key),
  );

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <TabBarView
        activeIndex={activeIndex}
        onPressTab={(i) => {
          const route = visible[i];
          if (!route) return;
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (i !== activeIndex && !event.defaultPrevented) navigation.navigate(route.name);
        }}
      />
    </View>
  );
}

/** Nombre previo (compatibilidad con rutas existentes). */
export const TabBar = FloatingTabBar;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { width: BAR_W, height: BAR_H },
  active: { position: 'absolute', top: 0, left: 0, width: ACTIVE_W, height: BAR_H },
  fill: { width: ACTIVE_W, height: BAR_H },
  item: {
    position: 'absolute',
    top: 0,
    height: BAR_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
