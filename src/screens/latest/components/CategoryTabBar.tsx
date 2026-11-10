import React from 'react';
import { StyleSheet, View } from 'react-native';
import { DrawerActions, useNavigation } from '@react-navigation/native';
import { UnderlineTabBar } from '../../../components/UnderlineTabBar';
import { LatestViewModel } from '../types';

interface CategoryTabBarProps {
  vm: LatestViewModel;
  sticky?: boolean;
}

export function CategoryTabBar({ vm, sticky = true }: CategoryTabBarProps) {
  const navigation = useNavigation<any>();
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

  const handleOpenDrawerMenu = () => {
    try {
      navigation.dispatch(DrawerActions.openDrawer());
    } catch {
      navigation.getParent()?.dispatch(DrawerActions.openDrawer());
    }
  };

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
        onPressMenu={handleOpenDrawerMenu}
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
