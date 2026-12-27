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
            packages = with pkgs; [ actionlint gh git gitleaks gnumake nodejs_24 shellcheck tmux ];
            # Not on PATH as `claude`: the one you work in stays your own.
            PUNT_PANEL_CLAUDE = "${claude}/bin/claude";
            PUNT_PANEL_TMUX = "${pkgs.tmux}/bin/tmux";
            # Git does not take hooks from a repository, so the shell adds this one.
            shellHook = ''
              if hooks="$(git rev-parse --git-path hooks 2>/dev/null)" && [ ! -e "$hooks/pre-commit" ]; then
                install -D -m 755 ${./.githooks/pre-commit} "$hooks/pre-commit"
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
