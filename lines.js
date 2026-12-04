// Example lines. One line per row; {char} becomes the character's name.
export const STYLES = {
    'Jahil (Indo)': {
        waiting: 'Hayo, nungguin ya?\nSabar, {char} lagi ngetik\nKangen? Ngaku aja\nDeg-degan ya?',
        tap: 'Ih, colek-colek!\nApa sih, genit\nGa usah dipencet, aku malu',
        bye: 'Eh udah dateng, dadah!\nSelamat baca, jangan senyum-senyum',
        fail: 'Yah, gagal. Coba lagi?',
        idle: 'Hayo, ngapain di situ?\nKok sepi, kangen aku ya?\nCoba colek aku dong',
    },
    'Manis (Indo)': {
        waiting: 'Hai~ aku temenin ya\nSebentar lagi kok\nUdah minum belum?',
        tap: 'Hehe, halo!\nAku di sini kok',
        bye: 'Udah ada balasannya, dadah~',
        fail: 'Gapapa, kita coba lagi ya',
        idle: 'Hai~ aku cuma mampir\nJangan lupa minum ya\nAku di sini kok',
    },
    'Tsundere (Indo)': {
        waiting: 'Bukan berarti aku nemenin kamu ya\nLama banget sih... bukan aku yang nunggu!',
        tap: 'B-baka! Jangan pegang-pegang!\nApaan sih!',
        bye: 'Tuh udah dateng. Aku pergi, jangan kangen!',
        fail: 'Hmph, gagal. Bukan salahku!',
        idle: 'B-bukan berarti aku nungguin kamu!\nHmph, kok diem aja sih',
    },
    'Tease (English)': {
        waiting: 'Waiting for me? Cute.\n{char} is still typing...\nSomeone is impatient',
        tap: 'Hey! Hands off!\nPoking me again?',
        bye: 'It is here! Bye bye~',
        fail: 'Oops, that failed. Try again?',
        idle: 'Hello? Anyone there?\nI got bored. Talk to me~\nYou forgot about me, huh?',
    },
};

export const pickLine = (text, name, previous = '', random = Math.random) => {
    const all = String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
    const options = all.length > 1 ? all.filter((l) => l.replaceAll('{char}', name) !== previous) : all;
    return (options[Math.floor(random() * options.length)] ?? '').replaceAll('{char}', name);
};
