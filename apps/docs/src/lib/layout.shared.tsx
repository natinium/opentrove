import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { OpenTroveLogo } from "@/components/opentrove-logo";
import { gitConfig } from "@/lib/shared";

/** Shared options for the Home and Docs layouts (navbar, links). */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <OpenTroveLogo tag="Docs" />,
      transparentMode: "top",
    },
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
