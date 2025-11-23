const standardRanks = Object.freeze({
  three: 1,
  four: 2,
  five: 3,
  six: 4,
  seven: 5,
  eight: 6,
  nine: 7,
  ten: 8,
  jack: 9,
  queen: 10,
  king: 11,
  ace: 12,
  two: 13,
  joker: 14,
});
const revolutionRanks = Object.freeze({
  three: 13,
  four: 12,
  five: 11,
  six: 10,
  seven: 9,
  eight: 8,
  nine: 7,
  ten: 6,
  jack: 5,
  queen: 4,
  king: 3,
  ace: 2,
  two: 1,
  joker: 14,
});
const suits = ["heart", "spade", "diamond", "club"];

class Card {
  rank;
  suit;

  constructor(rank, suit) {
    this.rank = rank;
    this.suit = suit;
  }
}
class Deck {
  cards;
  constructor() {
    this.cards = [];
    // create deck
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 13; j++) {
        const card = new Card(Object.keys(standardRanks)[j], suits[i]);
        this.cards.push(card);
      }
    }
    // add 2 distinct jokers
    this.cards.push(new Card("joker", "red"), new Card("joker", "black"));
    // shuffle
    for (let i = this.cards.length - 1; i >= 0; i--) {
      let index = Math.floor(Math.random() * (i + 1));
      [this.cards[i], this.cards[index]] = [this.cards[index], this.cards[i]];
    }
  }

  // debugging
  printDeck() {
    let i = 1;
    for (const card of this.cards) {
      console.log(`${i++}: ${card.rank} of ${card.suit}s`);
    }
  }
}

class GameManager {
  constructor() {
    this.deck = new Deck();

    this.players = [];
    this.playOrder = [];
    this.winner = null;

    this.stack = [];
    this.trickQuantity = 0;
    this.topRank = 0;
    this.passes = 0;

    this.revolution = false;

    this.ranks = standardRanks;
  }

  addPlayer(client) {
    const player = new Player(this, client);
    this.players.push(player);
  }

  setupGame() {
    var firstPlayer;
    const ids = [1, 2, 3, 4];
    // create players and deal cards
    for (let i = 0; i < 4; i++) {
      var player;
      if (i < this.players.length) {
        // real player
        player = this.players[i];
      } else {
        // create bot
        player = new Player(this, { ws: null, id: ids[i] });
        this.players.push(player);
      }
      // card dealing
      for (let j = 0; j < 13; j++) {
        const card = this.deck.cards.pop(); // get card from deck
        // 3 of diamonds --> go first
        if (card.rank == "three" && card.suit == "diamond") {
          firstPlayer = player;
        }
        player.hand.push(card);
      }
      this.playOrder.push(player);
    }
    // rotate turn order to player with the 3 of diamonds
    while (this.playOrder[0] != firstPlayer) {
      this.playOrder.push(this.playOrder.shift());
    }
    // deal leftover cards
    this.players[0].hand.push(this.deck.cards.pop());
    this.players[1].hand.push(this.deck.cards.pop());

    this.startNextTurn();
  }

  getPlayerById(id) {
    for (const player of this.players) {
      if (id === player.id) {
        return player;
      }
    }
    return null;
  }

  startNextTurn(prevHand) {
    // winner exists, game over
    if (this.winner) {
      return;
    }

    var msg = JSON.stringify({
      event: "new-turn",
      hand: prevHand,
    });
    this.sendToAllPlayers(msg);

    const player = this.playOrder[0];

    if (player.id <= 4) {
      // bot
      const set = player.autoTurn();
      this.processTurn(player.id, set);
    } else {
      // real player
      if (player && player.ws && player.ws.readyState === player.ws.OPEN) {
        player.ws.send(
          JSON.stringify({
            event: "player-turn",
            hand: player.hand,
            ranks: this.ranks,
            trickQuantity: this.trickQuantity,
            topRank: this.topRank,
          })
        );
      }
    }
  }

  validateTurn(player, chosenSet) {
    // passing
    if (chosenSet.length === 0) return true;

    // max of 4 cards
    if (chosenSet.length > 4) return false;

    // ensure no duplicates
    const checkSet = new Set(chosenSet);
    if (checkSet.size != chosenSet.length) {
      return false;
    }

    // correct amount
    if (chosenSet.length != this.trickQuantity && this.trickQuantity != 0) {
      return false;
    }

    chosenSet.sort((a, b) => this.ranks[a.rank] - this.ranks[b.rank]); // ensure sorted (to ignore jokers)
    var rank = chosenSet[0].rank;

    // verify identical ranks AND that player actually has the cards
    for (const card of chosenSet) {
      if (
        !player.hand.find((c) => c.rank == card.rank && c.suit == card.suit)
      ) {
        return false;
      }
      if (card.rank != rank && this.ranks[card.rank] != this.ranks["joker"]) {
        return false;
      }
    }

    // 3 of spades rule (3 of spades > joker)
    if (
      this.trickQuantity === 1 &&
      this.ranks[chosenSet[0].rank] === this.ranks["three"] &&
      chosenSet[0].suit === "spade"
    )
      return true;

    // proper rank order
    if (this.ranks[rank] <= this.topRank) {
      return false;
    }

    return true;
  }

  processTurn(id, chosenSet) {
    // incorrect player has gone
    const player = this.getPlayerById(id);
    if (player != this.playOrder[0]) return false;

    // ensure the cards played are valid
    if (!this.validateTurn(player, chosenSet)) return false;

    // revolution, change order of ranks
    if (chosenSet.length === 4) {
      this.revolution = !this.revolution;
      if (this.revolution) {
        this.ranks = revolutionRanks;
      } else {
        this.ranks = standardRanks;
      }
    }

    // process set
    var msg;
    if (chosenSet.length === 0) {
      // pass
      msg = `Player ${player.id} has passed!`;
      this.sendToAllPlayers(JSON.stringify({ event: "update", status: msg }));
      this.passes++;
    } else {
      // move cards from hand to stack
      msg =
        `Player ${player.id} has played! ` +
        chosenSet[0].rank +
        " x" +
        chosenSet.length;
      this.sendToAllPlayers(JSON.stringify({ event: "update", status: msg }));
      player.removeCards(chosenSet);
      this.stack.push(...chosenSet);
      // adjust variables
      this.trickQuantity = chosenSet.length;
      this.topRank = this.ranks[chosenSet[0].rank];
      this.passes = 0;
    }

    // check if winner (empty hand)
    if (player.hand.length === 0) {
      this.winner = player;
      console.log(`Player ${player.id} has won`);
      this.sendToAllPlayers(
        JSON.stringify({ event: "winner", winner: this.winner.id })
      );
      this.sendToAllPlayers(
        JSON.stringify({ event: "update", status: `player ${this.winner.id} has won` })
      );
      return true;
    }

    // update visuals

    // check to start or continue the trick
    if (this.passes === 4) {
      // full cycle of passes, start new trick
      // last player to place cards goes again
      this.trickQuantity = 0;
      this.passes = 0;
      this.topRank = 0;
      this.sendToAllPlayers(
        JSON.stringify({
          event: "update",
          status: `All players passed. Starting new trick. Your turn, player ${this.playOrder[0].id}`,
        })
      );
    } else {
      // eight played OR three of spades played over single joker, start new trick
      if (chosenSet.length > 0) {
        if (
          this.ranks["eight"] == this.ranks[chosenSet[0].rank] ||
          (this.trickQuantity === 1 &&
            this.ranks[chosenSet[0].rank] === this.ranks["three"] &&
            chosenSet[0].suit === "spade")
        ) {
          this.sendToAllPlayers(
            JSON.stringify({
              event: "update",
              status: "Eight played, new trick started",
            })
          );
          this.trickQuantity = 0;
          this.passes = 0;
          this.topRank = 0;
        } else {
          // no special condition, cards were played, go to next player
          this.playOrder.push(this.playOrder.shift());
        }
      } else {
        // turn passed, cycle not complete, go to next player
        this.playOrder.push(this.playOrder.shift());
      }
    }

    this.startNextTurn(chosenSet);
  }

  sendToAllPlayers(message) {
    // message should be json
    this.players.forEach((p) => {
      if (p.ws && p.ws.readyState === p.ws.OPEN) {
        p.ws.send(message);
      }
    });
  }
}

class Player {
  constructor(gameManager, client) {
    this.ws = client.ws;
    this.id = client.id;
    this.gameManager = gameManager;
    this.hand = [];
  }
  // sort hand
  sortHand() {
    this.hand.sort(
      (a, b) => this.gameManager.ranks[a.rank] - this.gameManager.ranks[b.rank]
    );
  }
  // remove cards from hand
  removeCards(cards) {
    for (const c of cards) {
      const i = this.hand.findIndex(
        (h) => h.rank === c.rank && h.suit === c.suit
      );
      if (i !== -1) this.hand.splice(i, 1);
    }
  }
  // find largest sets that can be constructed by each rank
  findSets() {
    const sets = {
      singles: [],
      doubles: [],
      triples: [],
      quads: [],
    };

    this.sortHand();

    let currentRank = null;
    let group = [];

    for (const card of this.hand) {
      // different rank found
      if (card.rank != currentRank) {
        // add previous set
        if (group.length > 0) {
          if (group.length === 1) sets.singles.push(group.slice());
          else if (group.length === 2) sets.doubles.push(group.slice());
          else if (group.length === 3) sets.triples.push(group.slice());
          else if (group.length === 4) sets.quads.push(group.slice());
        }
        // create next set
        currentRank = card.rank;
        group = [card];
      } else {
        // add to existing set
        group.push(card);
      }
    }

    // handle final set
    if (group.length > 0) {
      if (group.length === 1) sets.singles.push(group.slice());
      else if (group.length === 2) sets.doubles.push(group.slice());
      else if (group.length === 3) sets.triples.push(group.slice());
      else if (group.length === 4) sets.quads.push(group.slice());
    }

    return sets;
  }
  // automatically choose the best* possible set for a turn
  autoTurn() {
    const sets = this.findSets();
    var chosenSet = [];
    if (this.gameManager.trickQuantity === 0) {
      // initial turn of trick, get smallest rank in largest possible set
      chosenSet =
        sets.quads[0] || sets.triples[0] || sets.doubles[0] || sets.singles[0];
    } else {
      // mid-trick
      const pool =
        this.gameManager.trickQuantity === 4
          ? sets.quads
          : this.gameManager.trickQuantity === 3
          ? sets.triples
          : this.gameManager.trickQuantity === 2
          ? sets.doubles
          : sets.singles;
      for (const set of pool) {
        if (this.gameManager.ranks[set[0].rank] > this.gameManager.topRank) {
          chosenSet = set;
          break;
        }
      }
    }
    return chosenSet;
  }
}

/*
// lists each player's cards
function displayPlayers(gm) {
  const elements = document.getElementsByClassName("player-box");
  let string = "";
  let i = 0;
  for (const element of elements) {
    string = "";
    const player = gm.players[i++];
    string += "Player " + player.id + ":\n" + player.printHand();
    element.innerText = string;
  }
}
*/

export { GameManager };
