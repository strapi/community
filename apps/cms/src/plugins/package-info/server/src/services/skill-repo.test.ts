import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findReadme,
  findSkillFiles,
  parseSkillFrontmatter,
  parseSkillLocation,
  stripFrontmatter,
} from "./skill-repo.ts";

describe("parseSkillLocation", () => {
  it("reads a plain GitHub repository URL", () => {
    assert.deepEqual(parseSkillLocation("https://github.com/strapi/skills"), {
      provider: "github",
      owner: "strapi",
      repo: "skills",
      ref: null,
      dir: "",
    });
  });

  it("reads a folder from a GitHub tree URL", () => {
    assert.deepEqual(
      parseSkillLocation(
        "https://github.com/acme/skills/tree/main/strapi/content-types",
      ),
      {
        provider: "github",
        owner: "acme",
        repo: "skills",
        ref: "main",
        dir: "strapi/content-types",
      },
    );
  });

  it("accepts a blob link straight to SKILL.md", () => {
    const loc = parseSkillLocation(
      "https://github.com/acme/skills/blob/dev/foo/SKILL.md",
    );
    assert.deepEqual(loc, {
      provider: "github",
      owner: "acme",
      repo: "skills",
      ref: "dev",
      dir: "foo",
    });
  });

  it("reads GitLab tree URLs", () => {
    assert.deepEqual(
      parseSkillLocation("https://gitlab.com/group/sub/proj/-/tree/main/a/b"),
      {
        provider: "gitlab",
        project: "group/sub/proj",
        ref: "main",
        dir: "a/b",
      },
    );
  });

  it("flags other hosts as unknown", () => {
    assert.deepEqual(parseSkillLocation("https://bitbucket.org/a/b"), {
      provider: "unknown",
    });
  });
});

describe("findSkillFiles", () => {
  // Shapes of real skill repos: a collection, a nested collection, and a
  // project that keeps its skill under .claude/skills.
  const collection = [
    "README.md",
    ".claude-plugin/plugin.json",
    "agents/reviewer.md",
    "skills/strapi-ui-design/SKILL.md",
    "skills/strapi-plugin-dev/SKILL.md",
    "skills/strapi-plugin-dev/patterns.md",
  ];

  it("finds every skill in a collection", () => {
    assert.deepEqual(findSkillFiles(collection), [
      "skills/strapi-plugin-dev/SKILL.md",
      "skills/strapi-ui-design/SKILL.md",
    ]);
  });

  it("finds nested and dot-folder skills", () => {
    assert.deepEqual(
      findSkillFiles([
        "skills/cms/strapi-docs-mcp/SKILL.md",
        ".claude/skills/wordpress-to-strapi-migration/SKILL.md",
        "src/index.js",
      ]),
      [
        ".claude/skills/wordpress-to-strapi-migration/SKILL.md",
        "skills/cms/strapi-docs-mcp/SKILL.md",
      ],
    );
  });

  it("puts a root SKILL.md first", () => {
    assert.deepEqual(findSkillFiles(["examples/x/SKILL.md", "SKILL.md"]), [
      "SKILL.md",
      "examples/x/SKILL.md",
    ]);
  });

  it("limits the search to a linked folder", () => {
    assert.deepEqual(findSkillFiles(collection, "skills/strapi-ui-design"), [
      "skills/strapi-ui-design/SKILL.md",
    ]);
  });

  it("ignores dependencies and look-alike names", () => {
    assert.deepEqual(
      findSkillFiles([
        "node_modules/pkg/skills/x/SKILL.md",
        "docs/MY-SKILL.md",
        "skill.md",
      ]),
      [],
    );
  });
});

describe("findReadme", () => {
  it("finds the README directly in the folder only", () => {
    const paths = ["README.md", "skills/README.md", "skills/a/README.md"];
    assert.equal(findReadme(paths), "README.md");
    assert.equal(findReadme(paths, "skills"), "skills/README.md");
    assert.equal(findReadme(paths, "docs"), null);
  });
});

describe("parseSkillFrontmatter", () => {
  it("reads plain values", () => {
    assert.deepEqual(
      parseSkillFrontmatter(
        "---\nname: strapi-ct\ndescription: Builds content types\nallowed-tools: Read\n---\n# Hi",
      ),
      { ok: true, name: "strapi-ct", description: "Builds content types" },
    );
  });

  it("reads quoted values and folded block scalars", () => {
    assert.deepEqual(
      parseSkillFrontmatter(
        "---\nname: 'wp-to-strapi'\ndescription: >-\n  Migrate a WordPress site\n  into Strapi v5.\nlicense: MIT\n---\n",
      ),
      {
        ok: true,
        name: "wp-to-strapi",
        description: "Migrate a WordPress site into Strapi v5.",
      },
    );
  });

  it("fails without frontmatter", () => {
    assert.deepEqual(parseSkillFrontmatter("# Just a readme"), {
      ok: false,
      error: "no YAML frontmatter",
    });
  });

  it("names the missing keys", () => {
    assert.deepEqual(parseSkillFrontmatter("---\nname: x\n---\nbody"), {
      ok: false,
      error: "frontmatter is missing description",
    });
  });
});

describe("stripFrontmatter", () => {
  it("drops the frontmatter and keeps the body", () => {
    assert.equal(
      stripFrontmatter("---\nname: x\ndescription: y\n---\n\n# Title\nBody"),
      "# Title\nBody",
    );
  });
});
