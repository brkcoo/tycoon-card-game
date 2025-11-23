const handManager = () => {
  const selectedCards = [];
  var trickQuantity, topRank, ranks, hand; // receive from server

  // set up chooseable cards for current player hand
  function createHand(data) {
    trickQuantity = data.trickQuantity;
    topRank = data.topRank;
    ranks = data.ranks;
    hand = data.hand;

    const grid = document.getElementById("cards-grid");
    grid.innerHTML = "";

    sortHand();

    hand.forEach((card, i) => {
      const label = createCardElement(card);

      // fan
      const angle = -10 + 20 * (i / (hand.length - 1));
      label.style.setProperty("--rotation", `${angle}deg`);
      const lift = -20 * (1 - Math.abs(i / (hand.length - 1) - 0.5) * 2);
      label.style.setProperty("--lift", `${lift}px`);

      // card (de)selection
      label.addEventListener("click", () => {
        if (label.dataset.state === "selected") {
          // deselect a card
          label.setAttribute("data-state", "deselected");
          selectedCards.splice(
            selectedCards.findIndex((x) => x === card),
            1
          );
        } else {
          // select a card
          if (validateSelection(card)) {
            label.setAttribute("data-state", "selected");
            selectedCards.push(card);
          }
        }
      });

      grid.appendChild(label);
    });
  }

  function createCardElement(card) {
    // card
    const label = document.createElement("label");
    label.className = "card " + (card.suit ? `suit-${card.suit}` : "");
    label.setAttribute("role", "listitem");
    // container with rank,suit
    const face = document.createElement("div");
    face.className = "face";

    const cornerTL = document.createElement("div");
    cornerTL.className = "corner tl";

    const cornerBR = document.createElement("div");
    cornerBR.className = "corner br";

    face.append(cornerTL);
    face.append(cornerBR);

    // rank
    const rankEl = document.createElement("div");
    rankEl.className = "rank";
    rankEl.textContent = rankChar(card.rank);

    // suit
    const suitEl = document.createElement("div");
    suitEl.className = "suit";
    suitEl.textContent = suitChar(card.suit);

    cornerBR.appendChild(rankEl);
    cornerBR.appendChild(suitEl);
    cornerTL.appendChild(rankEl.cloneNode(true));
    cornerTL.appendChild(suitEl.cloneNode(true));

    label.appendChild(face);

    return label;
  }
  // sort hand
  function sortHand() {
    hand.sort((a, b) => ranks[a.rank] - ranks[b.rank]);
  }

  // validate selection on the player's side
  function validateSelection(chosenCard) {
    // max cards already selected
    if (selectedCards.length >= trickQuantity && trickQuantity != 0)
      return false;

    // same card already selected
    if (selectedCards.findIndex((x) => x === chosenCard) != -1) return false;

    // not high enough
    if (ranks[chosenCard.rank] <= topRank) return false;

    // ensures matching rank
    if (selectedCards.length > 0) {
      selectedCards.sort((a, b) => ranks[a.rank] - ranks[b.rank]); // sort to ignore jokers
      var rank = selectedCards[0].rank;

      if (
        chosenCard.rank != rank &&
        ranks[chosenCard.rank] != ranks["joker"] &&
        ranks[rank] != ranks["joker"]
      )
        return false;
    }

    // seems good
    return true;
  }

  function clearSelection() {
    selectedCards.length = 0;
    for (const el of document.getElementsByClassName("card")) {
      el.setAttribute("data-state", "deselected");
    }
  }

  function addToPlayArea(cards) {
    const container = document.getElementById("play-area");
    cards.forEach((card) => {
      const ele = createCardElement(card);
      container.append(ele);
    });
  }

  function suitChar(suit) {
    switch (suit) {
      case "heart":
        return "♥";
      case "spade":
        return "♠";
      case "diamond":
        return "♦";
      case "club":
        return "♣";
      default:
        return "";
    }
  }

  function rankChar(rank) {
    switch (rank) {
      case "three":
        return "3";
      case "four":
        return "4";
      case "five":
        return "5";
      case "six":
        return "6";
      case "seven":
        return "7";
      case "eight":
        return "8";
      case "nine":
        return "9";
      case "ten":
        return "10";
      case "jack":
        return "J";
      case "queen":
        return "Q";
      case "king":
        return "K";
      case "ace":
        return "A";
      case "two":
        return "2";
      case "joker":
        return "JOKER";
      default:
        return "";
    }
  }

  return { selectedCards, createHand, clearSelection, addToPlayArea };
};

export { handManager };
