#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

async function buildFabricCache() {
  console.log('📦 Obteniendo versiones de Minecraft...');
  
  try {
    // Obtener todas las versiones de Minecraft
    const manifestRes = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json');
    const manifest = await manifestRes.json();
    
    const versions = manifest.versions
      .filter(v => v.type === 'release')
      .map(v => v.id);
    
    console.log(`✅ Encontradas ${versions.length} versiones de Minecraft`);
    
    const fabricCache = {};
    let successCount = 0;
    let failCount = 0;
    
    // Procesar versiones en paralelo (10 a la vez para no sobrecargar)
    const batchSize = 10;
    
    for (let i = 0; i < versions.length; i += batchSize) {
      const batch = versions.slice(i, i + batchSize);
      const promises = batch.map(async (version) => {
        try {
          const res = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${version}`);
          
          if (!res.ok) {
            return { version, loaders: null };
          }
          
          const loaders = await res.json();
          
          if (Array.isArray(loaders) && loaders.length > 0) {
            const fabricVersions = loaders.map(loader => ({
              version: loader.loader?.version || loader.version,
              stable: loader.loader?.stable ?? loader.stable ?? false
            }));
            return { version, loaders: fabricVersions };
          }
          
          return { version, loaders: null };
        } catch (error) {
          console.warn(`⚠️  Error en ${version}:`, error.message);
          return { version, loaders: null };
        }
      });
      
      const results = await Promise.all(promises);
      
      for (const result of results) {
        if (result.loaders && result.loaders.length > 0) {
          fabricCache[result.version] = result.loaders;
          successCount++;
          console.log(`✓ ${result.version} (${result.loaders.length} loaders)`);
        } else {
          failCount++;
        }
      }
      
      console.log(`Procesadas ${Math.min(i + batchSize, versions.length)}/${versions.length} versiones...`);
    }
    
    console.log(`\n📊 Resultado: ${successCount} versiones con soporte Fabric, ${failCount} sin soporte`);
    
    // Guardar archivo
    const outputPath = path.join(__dirname, '../resources/fabric-versions-common.json');
    const dir = path.dirname(outputPath);
    
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    fs.writeFileSync(outputPath, JSON.stringify(fabricCache, null, 2));
    console.log(`✅ Cache guardado en: ${outputPath}`);
    
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

buildFabricCache();
