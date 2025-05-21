cd server/src/shared
gleam build --target javascript
rsync -av --delete --include '*/' --include '*.mts' --include '*.mjs' --include 'gleam_version' --exclude '*' build/dev/javascript/ ../../../web/src/generated/
rm -rf build
