# Robot triangle budgets

Fuel Lab v69 uses one geometry budget per robot, including reused instances. For models with a reactive hopper net, the shared 15,800-triangle mesh is included separately. The budget does not include the field, fuel balls, or shadow pass.

| Team | Robot | Original GLB tris | Optimized GLB tris | With reactive net | Worst main pass* |
|---|---|---|---|---|---|
| 581 | Blazing Bulldogs | 320,786 | 79,872 | 95,672 | 98,526 |
| 1114 | Simbot Tim | 366,643 | 82,075 | 97,875 | 98,289 |
| 1425 | Relic | 965,000 | 97,191 | 97,191 | 98,984 |
| 1678 | Limestone | 965,323 | 82,388 | 98,188 | 98,836 |
| 1690 | Kepler | 275,768 | 79,779 | 95,579 | 97,971 |
| 1706 | Mirage | 261,507 | 80,301 | 96,101 | 98,944 |
| 4915 | Artemis | 964,795 | 96,421 | 96,421 | 97,706 |
| 5000 | Icarus | 964,597 | 98,366 | 98,366 | 98,366 |
| 6328 | Darwin | 965,214 | 81,348 | 97,148 | 97,864 |
| 6800 | Downpour | 835,981 | 81,808 | 97,608 | 98,548 |
| 7769 | CHUNK | 231,558 | 77,552 | 93,352 | 97,938 |
| 9072 | Asura | 995,587 | 82,294 | 98,094 | 98,824 |

*The upper bound counts both sides of double-sided transparent materials, which may be rendered twice. The reactive net, animated mechanisms, wheel assemblies, and game physics are retained. Unseen CAD hardware and superseded baked-in net geometry are omitted.*
