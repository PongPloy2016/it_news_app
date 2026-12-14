import React from 'react';
import { StyleSheet, View } from 'react-native';
import { UnderlineTabBar } from '../../../components/UnderlineTabBar';
import { LatestViewModel } from '../types';

interface CategoryTabBarProps {
  vm: LatestViewModel;
  sticky?: boolean;
}

export function CategoryTabBar({ vm, sticky = true }: CategoryTabBarProps) {
  const indicatorColor =
    vm.activeGroupKey === 'all'
      ? vm.colors.primary
      : vm.activeGroup?.color ?? vm.colors.primary;

  const hasCustomizations =
    vm.followedCategories.length > 0 ||
    vm.homePrefs.hiddenCategories.length > 0 ||
    !vm.homePrefs.showTicker ||
    !vm.homePrefs.showHero ||
    !vm.homePrefs.showQuickNav ||
    vm.homePrefs.sectionLayout !== 'hybrid';

  return (
    <View
      style={[
        sticky ? styles.stickyContainer : styles.inlineContainer,
        sticky && {
          backgroundColor: vm.colors.surface,
          borderBottomColor: vm.colors.border,
        },
      ]}
    >
      <UnderlineTabBar
        scrollable
        tabs={vm.categoryTabs}
        activeKey={vm.activeGroupKey}
        onChange={vm.handleCategoryTabChange}
        indicatorColor={indicatorColor}
        onPressCustomize={
          vm.remoteSettings.home_customizer_enabled !== false
            ? () => vm.setIsHomeCustomizerOpen(true)
            : undefined
        }
        hasCustomizations={hasCustomizations}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stickyContainer: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 10,
  },
  inlineContainer: {
    marginHorizontal: -16,
    marginBottom: 8,
  },
});
