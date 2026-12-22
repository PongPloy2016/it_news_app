import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemeAmbientBackground } from '../../components/ThemeAmbientBackground';
import { HomeCustomizerModal } from '../../components/home/HomeCustomizerModal';
import { useLatestViewModel } from './useLatestViewModel';
import { AllCategoriesView } from './components/AllCategoriesView';
import { CategoryFeedView } from './components/CategoryFeedView';
import { HtmlFeedView } from './components/HtmlFeedView';

export function LatestScreen() {
  const vm = useLatestViewModel();
  const { colors, activeGroupKey, activeGroup } = vm;
  const accentColor =
    activeGroupKey !== 'all' && activeGroup?.color ? activeGroup.color : colors.primary;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ThemeAmbientBackground accentColor={accentColor} />

      {vm.isHtmlFeed ? (
        <HtmlFeedView vm={vm} />
      ) : vm.activeGroupKey === 'all' ? (
        <AllCategoriesView vm={vm} />
      ) : (
        <CategoryFeedView vm={vm} />
      )}
      <HomeCustomizerModal vm={vm} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
