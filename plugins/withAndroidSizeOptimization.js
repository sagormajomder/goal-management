const {
  withAppBuildGradle,
  withGradleProperties,
} = require('expo/config-plugins');

const GRADLE_SIZE_PROPERTIES = [
  { key: 'android.enableMinifyInReleaseBuilds', value: 'true' },
  { key: 'android.enableShrinkResourcesInReleaseBuilds', value: 'true' },
  { key: 'android.enablePngCrunchInReleaseBuilds', value: 'true' },
  { key: 'expo.gif.enabled', value: 'false' },
  { key: 'expo.webp.enabled', value: 'false' },
  { key: 'expo.webp.animated', value: 'false' },
  {
    key: 'android.packagingOptions.excludes',
    value:
      'META-INF/DEPENDENCIES,META-INF/LICENSE,META-INF/LICENSE.txt,META-INF/NOTICE,META-INF/NOTICE.txt',
  },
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
 * Optimizes Android release builds (Play Store AAB & APK) by enabling R8 minification,
 * resource shrinking, PNG crunching, English-only resource packaging, metadata stripping,
 * and disabling unused Fresco GIF/WebP native decoders.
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

    if (
      !contents.includes('resourceConfigurations') &&
      !contents.includes('resConfigs')
    ) {
      contents = contents.replace(
        /(defaultConfig\s*\{)/,
        `$1\n        resourceConfigurations += ["en"]`,
      );
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
};
