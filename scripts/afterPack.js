const path = require('path');
const { rcedit } = require('rcedit');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const exePath = path.join(context.appOutDir, 'Zapret.GUI.exe');
  const iconPath = path.resolve(context.packager.projectDir, 'assets', 'icon.ico');

  console.log('Patching PE resources with rcedit:', exePath);
  await rcedit(exePath, {
    icon: iconPath,
    'version-string': {
      ProductName: 'Zapret.GUI',
      FileDescription: 'Zapret.GUI',
      InternalName: 'Zapret.GUI',
      OriginalFilename: 'Zapret.GUI.exe',
      CompanyName: 'DarkNet35',
    },
    'requested-execution-level': 'requireAdministrator',
  });
  console.log('PE resources patched cleanly!');
};
