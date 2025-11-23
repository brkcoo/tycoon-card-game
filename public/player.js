import { handManager } from "./playerCardHandling.js";

const ws = new WebSocket("ws://localhost:1967");

const hm = handManager();
var canSubmit = false;

const status = document.getElementById("status-update");

ws.onmessage = function (event) {
  const parsed = JSON.parse(event.data);
  console.log(parsed);

  switch (parsed.event) {
    case "update":
      status.innerText = parsed.status;
      break;
    case "player-turn":
      hm.createHand(parsed);
      canSubmit = true;
      break;
    case "new-turn":
      if (parsed.hand && parsed.hand.length > 0) {
        // show last played cards
        hm.addToPlayArea(parsed.hand);
      } else {
        // show that turn was passed
      }
      hm.clearSelection();
      break;
    default:
      break;
  }
};

function sendMessage() {
  const input = document.getElementById("messageInput");
  if (input.value) {
    ws.send(input.value);
    input.value = "";
  }
}

const setupButtons = (() => {
  const form = document.getElementById("play-form");
  const cancelBtn = document.getElementById("cancel-btn");

  // clear selection of cards
  cancelBtn.addEventListener("click", () => {
    hm.clearSelection();
  });

  // submit cards
  form.onsubmit = (ev) => {
    ev.preventDefault();
    if (!canSubmit) return;
    ws.send(JSON.stringify(hm.selectedCards));
  };
})();
