// このファイルを config.js としてコピーしてから使ってください。
window.APP_CONFIG = {
  apiBaseUrl: "http://localhost:8787",

  // true にすると履歴に参加者IDを表示します。
  // API 側 EXPOSE_PARTICIPANT_ID も同時に true にする必要があります。
  showParticipantId: false,

  // 履歴に表示する件数
  maxHistory: 10,
};
