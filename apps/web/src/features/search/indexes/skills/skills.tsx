"use client";

import type { InstantSearchServerState } from "react-instantsearch";
import { RefinementList } from "@/features/search/components/refinement-list/refinement-list";
import { SearchIndex } from "@/features/search/components/search-index";
import {
  SEARCH_INDEXES,
  categoryFilter as toCategoryFilter,
} from "@/features/search/lib/indexes";
import { Hit } from "./components";

interface SkillsSearchProps {
  serverState?: InstantSearchServerState;
  categoryFilter?: string;
  showFilters?: boolean;
}

const idx = process.env.NEXT_PUBLIC_MEILISEARCH_SKILLS_INDEX_NAME!;

const SkillsSearch = ({
  categoryFilter,
  serverState,
  showFilters = true,
}: SkillsSearchProps) => (
  <SearchIndex
    indexName={SEARCH_INDEXES.skills.indexName}
    serverState={serverState}
  >
    <SearchIndex.Layout>
      {showFilters && (
        <SearchIndex.Sidebar>
          <SearchIndex.FilterGroup label="Categories">
            <RefinementList sortBy={["count"]} attribute="categories.name" />
          </SearchIndex.FilterGroup>
        </SearchIndex.Sidebar>
      )}
      <SearchIndex.Content fullWidth={!showFilters}>
        <SearchIndex.SearchBox />
        <SearchIndex.Toolbar>
          <SearchIndex.Stats />
          <SearchIndex.SortBy
            items={[
              { value: `${idx}:stars:desc`, label: "Sort by: Github stars" },
              { value: `${idx}:createdAt:desc`, label: "Sort by: Newest" },
            ]}
          />
        </SearchIndex.Toolbar>
        <SearchIndex.Hits hitComponent={Hit} />
        <SearchIndex.Configure
          hitsPerPage={24}
          {...(categoryFilter && { filters: toCategoryFilter(categoryFilter) })}
        />
      </SearchIndex.Content>
    </SearchIndex.Layout>
  </SearchIndex>
);

export { SkillsSearch };
