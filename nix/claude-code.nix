# The Claude Code release the mods are tested against, straight from npm.
{ pkgs }:
let
  pin = pkgs.lib.importJSON ./claude-code.json;
  inherit (pkgs.stdenv.hostPlatform) system;
  build = {
    x86_64-linux = "linux-x64";
    aarch64-darwin = "darwin-arm64";
  }.${system};
in
pkgs.stdenvNoCC.mkDerivation {
  pname = "claude-code";
  inherit (pin) version;
  src = pkgs.fetchurl {
    url = "https://registry.npmjs.org/@anthropic-ai/claude-code-${build}/-/claude-code-${build}-${pin.version}.tgz";
    hash = pin.hashes.${system};
  };
  # The program carries its own code after the executable; any rewrite breaks it.
  dontStrip = true;
  dontPatchELF = true;
  dontFixup = true;
  installPhase = "install -Dm755 claude $out/bin/claude";
}
