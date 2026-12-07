import { AppWindow, LayoutGrid, Sparkles } from "lucide-react";
import type { InstantSearchServerState } from "react-instantsearch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PackagesSearch } from "@/features/search/indexes/packages";
import { SkillsSearch } from "@/features/search/indexes/skills";
import { TemplatesSearch } from "@/features/search/indexes/templates";

type Props = {
  packagesServerState?: InstantSearchServerState;
  templatesServerState?: InstantSearchServerState;
  skillsServerState?: InstantSearchServerState;
};

const MarketplaceSearch = ({
  packagesServerState,
  templatesServerState,
  skillsServerState,
}: Props) => {
  return (
    <Tabs defaultValue="packages" className="w-full">
      <TabsList className="border-(--color-neutral300) pb-10">
        <TabsTrigger value="packages" icon={<LayoutGrid className="h-4 w-4" />}>
          Packages
        </TabsTrigger>
        <TabsTrigger value="templates" icon={<AppWindow className="h-4 w-4" />}>
          Templates
        </TabsTrigger>
        <TabsTrigger value="skills" icon={<Sparkles className="h-4 w-4" />}>
          Skills
        </TabsTrigger>
      </TabsList>
      <TabsContent value="packages">
        <PackagesSearch serverState={packagesServerState} />
      </TabsContent>
      <TabsContent value="templates">
        <TemplatesSearch serverState={templatesServerState} />
      </TabsContent>
      <TabsContent value="skills">
        <SkillsSearch serverState={skillsServerState} />
      </TabsContent>
    </Tabs>
  );
};

export { MarketplaceSearch };
