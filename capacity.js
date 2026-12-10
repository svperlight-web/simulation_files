// Approximate garage figures observed in FRS REBUILT v60.5.
const frs='https://rebuilt.frsim.com/';
const references={
    '1114': [['FRS garage estimate','~90 fuel',frs]],
    '1678': [['FRS garage estimate','~85 fuel',frs]],
    '1690': [['FRS garage estimate','~50 fuel',frs]],
    '1706': [['FRS garage estimate','~60 fuel',frs]],
    '5000': [['FRS Icarus 2.0 estimate','~60 fuel',frs]],
    '6328': [['Team net-hopper peak','~75 fuel','https://drive.google.com/file/d/1jdVGivUltPaQ3_wGDXRlkQZBLpTBDL2V/view']],
    '7769': [['Team reported hopper peak','~70 fuel','https://www.chiefdelphi.com/t/frc-7769-cad-tech-slides-chunk/521008'],
        ['Team match load','50–60 fuel','https://www.chiefdelphi.com/t/frc-7769-cad-tech-slides-chunk/521008']],
    '9072': [['Team hopper rating','45 fuel','https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421']],
};

// Repeatable sandbox intake runs (up to 96 feed attempts). These are
// observed loads, not onboard caps or guarantees for other driving patterns.
const pileLoads={
    '581': 45,
    '1114': 54,
    '1425': 25,
    '1678': 46,
    '1690': 42,
    '1706': 39,
    '4915': 20,
    '5000': 21,
    '6328': 70,
    '6800': 59,
    '7769': 67,
    '9072': 35,
};

export function capacityRows(id){
    const load=pileLoads[id];
    return [
        ...(load===undefined?[]:[['Fuel Lab intake test',load+' fuel']]),
        ...(references[id]??[])
    ];
}
