// The marketplace lists other plugins too (devoreum-gen, added by hand). The build owns only
// fal-media's entry and the marketplace's own fields; every other plugin entry is kept as it is,
// in its place.
export function marketplaceJson(existingText, plugin, marketplace) {
  const existing = existingText ? JSON.parse(existingText) : { plugins: [] };
  const entry = { name: plugin.name, description: plugin.description, version: plugin.version, source: `./plugins/${plugin.name}`, category: "media" };
  const plugins = [...(existing.plugins || [])];
  const at = plugins.findIndex((p) => p.name === plugin.name);
  if (at >= 0) plugins[at] = entry;
  else plugins.unshift(entry);
  return (
    JSON.stringify(
      {
        $schema: "https://anthropic.com/claude-code/marketplace.schema.json",
        name: marketplace.name,
        description: marketplace.description,
        owner: marketplace.owner,
        plugins,
      },
      null,
      2,
    ) + "\n"
  );
}
