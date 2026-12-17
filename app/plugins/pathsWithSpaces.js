// Dos scripts de compilación de iOS fallan si la carpeta del proyecto tiene espacios ("Projects 2026"): les pone comillas.
const { withPodfile, withXcodeProject } = require('expo/config-plugins');

const PODS_FIX = `
    installer.pods_project.targets.each do |target|
      target.shell_script_build_phases.each do |phase|
        phase.shell_script = phase.shell_script.sub(
          'bash -l -c "$PODS_TARGET_SRCROOT/../scripts/get-app-config-ios.sh"',
          'bash -l -c "\\\\"$PODS_TARGET_SRCROOT/../scripts/get-app-config-ios.sh\\\\""'
        )
      end
    end`;

module.exports = (config) => {
  config = withPodfile(config, (c) => {
    if (!c.modResults.contents.includes('get-app-config-ios')) {
      c.modResults.contents = c.modResults.contents.replace(
        'post_install do |installer|',
        (match) => match + PODS_FIX,
      );
    }
    return c;
  });
  return withXcodeProject(config, (c) => {
    const phases = c.modResults.hash.project.objects.PBXShellScriptBuildPhase;
    for (const phase of Object.values(phases)) {
      if (!phase.shellScript?.includes('react-native-xcode.sh')) continue;
      // `comando` → "$(comando)"
      phase.shellScript = phase.shellScript.replace(
        /`(\\"\$NODE_BINARY\\" --print [^`]*react-native-xcode\.sh[^`]*)`/,
        (_, command) => `\\"$(${command})\\"`,
      );
    }
    return c;
  });
};
