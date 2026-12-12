// Welcher Spielbildschirm gehört zu welchem Spiel?
export const playScreenFor = (game) => (game?.id === "ich-hab-noch-nie" ? "play-ihnn" : "play");
