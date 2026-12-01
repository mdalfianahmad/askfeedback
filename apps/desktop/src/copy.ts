// Desktop UI text from boards B0/B1 and the PRD criteria. Formatting rules live in packages/shared.
export const COPY = {
  unreachable: "Can't reach the server. Check this computer's internet connection, then try again.",
  keyNotFound: 'That key was not found. Check for typos. Keys have 16 letters and numbers.',
  keyHelper: 'Find it on your other computer: Settings, Workspace, Copy key.',
  rateLimited: 'Too many tries from this network. Wait 10 minutes, then try again.',
  badChar: "That character can't be in a key.",
  newKeyIntro: 'This is your new workspace key. Save it somewhere safe. You need it to connect any other computer.',
  newKeyWarning: 'Anyone with this key can see and edit your classes, events and responses. Do not share it with your audience.',
  createIntro: 'Create a workspace key for this computer. It links your classes, events and spreadsheets.',
  workspaceExists: "This server already has a workspace. Choose 'I have a key' and enter its key.",
  keyUnreadable: "This computer couldn't read the saved key. Enter it again.",
  keyRotatedElsewhere: "This computer's key no longer works. It may have been changed on another computer. Enter the current key.",
  rotateConfirm: 'Rotate the workspace key? Every other computer will be disconnected and will need the new key.',
  rotateNotChanged: 'The key was not changed. Try again.',
  disconnectConfirm:
    "Disconnect this computer? You'll need the workspace key to connect again. Classes, events and spreadsheets are not affected.",
} as const;
