# Fuel Lab release workflow

The playable source is in `outputs/Fuel-Lab-Pages/` in this workspace. It is at the repository root on GitHub.

- Changes to the playable simulator should be published as part of the task after local checks pass. Update `svperlight-web/simulation_files` and the `main` branch of `svperlight-web/fuel-lab`. GitHub Pages deploys the public game automatically from the latter branch.
- Keep the existing public URL at https://svperlight-web.github.io/fuel-lab/. Confirm the Pages run succeeds and that the new build loads there before reporting a release.
- On a release, keep the entry point, changed module URLs, and offline worker asset list and cache version in sync. Test online startup and the offline reload path when those files change.
- Use the measured fuel geometry and report pile test counts as measured loads. Reference garage and team capacities are estimates or published figures, not inventory limits.
