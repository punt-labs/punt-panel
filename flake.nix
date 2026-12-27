{
  description = "punt-panel development and verification";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-darwin" ];
      perSystem = system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
          inherit (pkgs) lib;
          claude = import ./nix/claude-code.nix { inherit pkgs; };
          app = name: {
            type = "app";
            meta.description = "punt-panel development: make ${name}";
            program = "${pkgs.writeShellScript "punt-panel-${name}" ''
              exec nix develop . --command make ${name} "$@"
            ''}";
          };
        in
        {
          devShells.default = pkgs.mkShellNoCC {
            packages = with pkgs; [ actionlint diffutils gh git gitleaks gnugrep gnumake nodejs_24 shellcheck tmux zizmor ];
            # Not on PATH as `claude`: the one you work in stays your own.
            PUNT_PANEL_CLAUDE = "${claude}/bin/claude";
            PUNT_PANEL_TMUX = "${pkgs.tmux}/bin/tmux";
            # Git does not take hooks from a repository, so the shell adds one, and
            # only to a checkout of this repository's own hooks folder: the shell
            # opens from anywhere, and core.hooksPath may name a folder many share.
            shellHook = ''
              if root="$(git rev-parse --show-toplevel 2>/dev/null)" &&
                cmp -s ${./.githooks/installed} "$root/.githooks/installed"; then
                hook="$(git rev-parse --git-path hooks/pre-commit)"
                if [ -z "$(git config core.hooksPath)" ] && [ ! -e "$hook" ]; then
                  install -D -m 755 ${./.githooks/installed} "$hook"
                elif ! grep -qs '\.githooks/pre-commit' "$hook"; then
                  echo "punt-panel: commits are not scanned for secrets. Have $hook run .githooks/pre-commit" >&2
                fi
              fi
            '';
          };
          apps = lib.genAttrs [
            "check" "coverage" "format" "lint" "test" "test-live" "typecheck"
          ] app;
        };
    in
    nixpkgs.lib.genAttrs [ "devShells" "apps" ]
      (output: nixpkgs.lib.genAttrs systems (system: (perSystem system).${output}));
}
