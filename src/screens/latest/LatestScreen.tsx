import React from 'react';
import { View } from 'react-native';
import { HomeCustomizerModal } from '../../components/home/HomeCustomizerModal';
import { useLatestViewModel } from './useLatestViewModel';
import { AllCategoriesView } from './components/AllCategoriesView';
import { CategoryFeedView } from './components/CategoryFeedView';
import { HtmlFeedView } from './components/HtmlFeedView';

export function LatestScreen() {
  const vm = useLatestViewModel();

  return (
    <View style={{ flex: 1 }}>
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
