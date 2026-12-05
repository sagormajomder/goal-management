const {
  withAppBuildGradle,
  withGradleProperties,
} = require('expo/config-plugins');

const GRADLE_SIZE_PROPERTIES = [
  { key: 'android.enableMinifyInReleaseBuilds', value: 'true' },
  { key: 'android.enableShrinkResourcesInReleaseBuilds', value: 'true' },
  { key: 'android.enableProguardInReleaseBuilds', value: 'true' },
];

function upsertGradleProperty(properties, key, value) {
  const existing = properties.find(
    (item) => item.type === 'property' && item.key === key,
  );
  if (existing) {
    existing.value = value;
  } else {
    properties.push({ type: 'property', key, value });
  }
}

/**
 * Enables Android R8 code shrinking/minification and resource shrinking for release builds
 * to significantly reduce Play Store AAB/APK download size.
 */
module.exports = function withAndroidSizeOptimization(config) {
  config = withGradleProperties(config, (modConfig) => {
    for (const { key, value } of GRADLE_SIZE_PROPERTIES) {
      upsertGradleProperty(modConfig.modResults, key, value);
    }
    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('shrinkResources')) {
      contents = contents.replace(
        /(minifyEnabled\s+[^\r\n]+)/,
        `$1\n            shrinkResources (findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: "false").toBoolean()`,
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
};
