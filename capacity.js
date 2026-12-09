// Approximate garage figures observed in FRS REBUILT v60.5.
const frs='https://rebuilt.frsim.com/';
const references={
    '1114': [['FRS garage estimate','~90 fuel',frs]],
    '1678': [['FRS garage estimate','~85 fuel',frs]],
    '1690': [['FRS garage estimate','~50 fuel',frs]],
    '1706': [['FRS garage estimate','~60 fuel',frs]],
    '5000': [['FRS Icarus 2.0 estimate','~60 fuel',frs]],
    '6328': [['Team net-hopper peak','~75 fuel','https://drive.google.com/file/d/1jdVGivUltPaQ3_wGDXRlkQZBLpTBDL2V/view']],
    '7769': [['FRS garage estimate','~75 fuel',frs],
        ['Team match load','50–60 fuel','https://www.chiefdelphi.com/t/frc-7769-cad-tech-slides-chunk/521008']],
    '9072': [['Team hopper rating','45 fuel','https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421']],
};

// Settled loads after the standard REBUILT pile passes, not an onboard cap.
const pileLoads={
    '581': 34,
    '1114': 28,
    '1425': 22,
    '1678': 37,
    '1690': 27,
    '1706': 28,
    '4915': 16,
    '5000': 15,
    '6328': 35,
    '7769': 39,
    '9072': 14,
};

export function capacityRows(id){
    const load=pileLoads[id];
    return [
        ...(load===undefined?[]:[['Fuel Lab pile test',load+' fuel']]),
        ...(references[id]??[])
    ];
}
