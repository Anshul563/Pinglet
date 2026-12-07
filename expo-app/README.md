# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Sideload APK updates

The in-app APK updater is enabled only when the native Android build is configured
with `SIDELOAD_BUILD=true`. Leave that variable unset for Play builds; they do not
request `REQUEST_INSTALL_PACKAGES`. A sideload build must be installed as a native
development or release build, not run in Expo Go.

For a release build, configure the sideload environment before running Expo
prebuild/build so the generated Android manifest includes the install permission:

```sh
cd expo-app
SIDELOAD_BUILD=true pnpm exec expo prebuild --platform android
SIDELOAD_BUILD=true pnpm exec expo run:android --variant release
```

In the admin API, create a release with its version code/name, minimum supported
version code, APK SHA-256, byte size, and notes. PUT the APK bytes to the returned
`uploadUrl` using `application/vnd.android.package-archive`, then activate that
release. The app streams APKs from `/app/releases/:id/apk` over HTTPS and checks
the APK's exact size and SHA-256 before opening Android's package installer.
Downloads resume after a pause or network interruption and fall back to a fresh
retry if the server cannot resume them.

To test end to end, build and install sideload v1 with `android.versionCode: 1`
in `app.json`, publish and activate v2 with version code `2` and the same Android
application ID and signing key, then open v1. Set v2's
`minSupportedVersionCode` to `1` for an optional update, or `2` to verify the
forced-update flow. The update modal only appears in a native sideload build, so
build v1 with `SIDELOAD_BUILD=true` and install the resulting APK before opening
it. Bump `android.versionCode` to `2` for the second build.

A minimal admin upload looks like this (the token must belong to an admin user):

```sh
SHA=$(sha256sum app-release.apk | cut -d' ' -f1)
SIZE=$(stat -c%s app-release.apk)
curl -X POST "$API/api/admin/app/releases" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d "{\"versionCode\":2,\"versionName\":\"1.0.1\",\"minSupportedVersionCode\":1,\"sha256\":\"$SHA\",\"sizeBytes\":$SIZE,\"notes\":[\"Bug fixes\"]}"
# PUT app-release.apk to data.uploadUrl with the same Authorization header and
# Content-Type: application/vnd.android.package-archive
# Then POST /api/admin/app/releases/<id>/activate
```
