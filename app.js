
const GOIVRank = (() => {

    // Android uygulamasındaki CP multiplier değerleri
    const cpm = [
        0.0939999968, 0.1663978696, 0.2157324702,
        0.2557200491, 0.2902498841, 0.3210875988,
        0.3492126763, 0.3752355874, 0.3995672762,
        0.4225000143, 0.4431075454, 0.4627983868,
        0.481684953, 0.499858439, 0.5173939466,
        0.5343543291, 0.5507926941, 0.5667545199,
        0.5822789073, 0.5974000096, 0.6121572852,
        0.6265671253, 0.6406529546, 0.6544356346,
        0.6679340005, 0.6811649203, 0.6941436529,
        0.7068842053, 0.7193990946, 0.7317000031,
        0.7377694845, 0.7437894344, 0.749761045,
        0.7556855083, 0.7615638375, 0.7673971653,
        0.7731865048, 0.7789327502, 0.7846369743,
        0.7903000116, 0.7953000069, 0.8003000021,
        0.8052999973, 0.8102999926, 0.8152999878,
        0.820299983, 0.8252999783, 0.8302999735,
        0.8353000283, 0.8403000236
    ];

    let pokemonList = [];
    let moveById = new Map();
    let moveByName = new Map();

    // Pokémon verilerini JSON dosyasından yükle
    async function loadPokemon() {
        const response = await fetch("./gamemaster.json");

        if (!response.ok) {
            throw new Error("gamemaster.json yüklenemedi.");
        }

        const root = await response.json();

        // Move metadata is used to show every Pokémon's available attacks
        // with proper display names and Pokémon GO type colors.
        moveById = new Map((root.moves || []).map(move => [move.moveId, move]));
        moveByName = new Map((root.moves || []).map(move => [String(move.name || "").toLowerCase(), move]));

        pokemonList = root.pokemon
            .filter(item => item.baseStats)
            .map(item => {
                const family = item.family || {};

                return {
                    name: item.speciesName || "",
                    speciesId: item.speciesId || "",
                    dex: item.dex || 0,
                    attack: item.baseStats.atk,
                    defense: item.baseStats.def,
                    hp: item.baseStats.hp,
                    types: item.types || [],
                    fastMoves: item.fastMoves || [],
                    chargedMoves: item.chargedMoves || [],
                    familyId: family.id || "",
                    evolutions: family.evolutions || [],
                    parent: family.parent || null,

                    // Mega, Shadow ve bölgesel form etiketleri
                    tags: item.tags || [],
                    eliteMoves: item.eliteMoves || [],
                    legacyMoves: item.legacyMoves || []
                };
            });

        return pokemonList;
    }

    // Pokémon arama
    function searchPokemon(query) {
        const search = query.trim().toLowerCase();

        if (!search) return [];

        return pokemonList.filter(pokemon =>
            pokemon.name.toLowerCase().includes(search) ||
            pokemon.speciesId.toLowerCase().includes(search)
        );
    }

    // Pokémon listesine erişim
    function getAllPokemon() {
        return pokemonList;
    }

    // Seviye CP multiplier hesaplama
    function getCpm(level) {
        const index = Math.floor(level) - 1;
        const current = cpm[index];

        if (level % 1 === 0) {
            return current;
        }

        const next = cpm[index + 1];

        return Math.sqrt(
            (current * current + next * next) / 2
        );
    }

    // Pokémon istatistiklerini hesaplama
    function calculateStats(pokemon, atk, def, hp, level) {
        const multiplier = getCpm(level);

        const attack = (pokemon.attack + atk) * multiplier;
        const defense = (pokemon.defense + def) * multiplier;

        const stamina = Math.max(
            10,
            Math.floor((pokemon.hp + hp) * multiplier)
        );

        const cp = Math.max(
            10,
            Math.floor(
                (pokemon.attack + atk) *
                Math.sqrt(pokemon.defense + def) *
                Math.sqrt(pokemon.hp + hp) *
                multiplier * multiplier / 10
            )
        );

        return {
            league: "",
            rank: 0,
            cp,
            level,
            statProduct: attack * defense * stamina,
            percentage: 0,
            pvpAttack: attack,
            pvpDefense: defense,
            pvpHp: stamina,
            attackIV: atk,
            defenseIV: def,
            hpIV: hp
        };
    }

    // Belirli IV kombinasyonu için en iyi seviyeyi bul
    function bestForIV(pokemon, atk, def, hp, limit) {
        let best = null;

        for (let step = 2; step <= 100; step++) {
            const result = calculateStats(
                pokemon,
                atk,
                def,
                hp,
                step / 2
            );

            if (
                result.cp <= limit &&
                (best === null ||
                    result.statProduct > best.statProduct)
            ) {
                best = result;
            }
        }

        return best || calculateStats(
            pokemon, atk, def, hp, 1
        );
    }

    // Lig sıralamasını ve Top 30 listesini hesapla
    function calculateLeagueDetails(
        pokemon,
        atkIV,
        defIV,
        hpIV,
        league,
        limit,
        minIV = 0
    ) {
        const rankings = [];

        for (let a = minIV; a <= 15; a++) {
            for (let d = minIV; d <= 15; d++) {
                for (let h = minIV; h <= 15; h++) {

                    const result = limit === Infinity
                        ? calculateStats(pokemon, a, d, h, 50)
                        : bestForIV(pokemon, a, d, h, limit);

                    rankings.push({
                        ...result,
                        league,
                        attackIV: a,
                        defenseIV: d,
                        hpIV: h
                    });
                }
            }
        }

        rankings.sort((a, b) =>
            (b.statProduct - a.statProduct) ||
            (a.attackIV - b.attackIV) ||
            (b.defenseIV - a.defenseIV) ||
            (b.hpIV - a.hpIV)
        );

        const bestProduct = rankings[0].statProduct;

        const ranked = rankings.map((result, index) => ({
            ...result,
            rank: index + 1,
            percentage: result.statProduct / bestProduct * 100
        }));

        const selected = ranked.find(result =>
            result.attackIV === atkIV &&
            result.defenseIV === defIV &&
            result.hpIV === hpIV
        );

        return {
            selected,
            top100: ranked.slice(0, 100)
        };
    }

    // Seçilen lig için hesaplama
    function calculateLeagueDetailsFor(
        pokemon,
        attackIV,
        defenseIV,
        hpIV,
        league,
        minIV = 0
    ) {
        if (
            ![attackIV, defenseIV, hpIV].every(
                value => Number.isInteger(value) &&
                         value >= 0 && value <= 15
            )
        ) {
            throw new Error("IV değerleri 0 ile 15 arasında olmalı.");
        }

        const limits = {
            "Little Cup": 500,
            "Great League": 1500,
            "Ultra League": 2500,
            "Master League": Infinity
        };

        if (![attackIV, defenseIV, hpIV].every(value => value >= minIV)) {
            throw new Error("These IV values are below the minimum for the selected encounter source (" + minIV + "/" + minIV + "/" + minIV + ").");
        }

        if (!(league in limits)) {
            throw new Error("Bilinmeyen lig: " + league);
        }

        return calculateLeagueDetails(
            pokemon,
            attackIV,
            defenseIV,
            hpIV,
            league,
            limits[league],
            minIV
        );
    }

    // Üç ana lig için hesaplama
    function calculate(pokemon, attackIV, defenseIV, hpIV) {
        return [
            calculateLeagueDetailsFor(
                pokemon, attackIV, defenseIV, hpIV,
                "Great League"
            ).selected,

            calculateLeagueDetailsFor(
                pokemon, attackIV, defenseIV, hpIV,
                "Ultra League"
            ).selected,

            calculateLeagueDetailsFor(
                pokemon, attackIV, defenseIV, hpIV,
                "Master League"
            ).selected
        ];
    }

    function getMoveDetails(moveIdOrName) {
        if (!moveIdOrName) return null;
        const key = String(moveIdOrName);
        return moveById.get(key) || moveByName.get(key.toLowerCase()) ||
            moveByName.get(key.replace(/_/g, " ").toLowerCase()) || null;
    }

    return {
        loadPokemon,
        searchPokemon,
        getMoveDetails,
        getAllPokemon,
        calculate,
        calculateLeagueDetailsFor
    };

})();

// Diğer JavaScript dosyalarından erişilebilir
window.GOIVRank = GOIVRank;
