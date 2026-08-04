use tauri_plugin_sql::{Migration, MigrationKind};

pub const DB_URL: &str = "sqlite:retro-collect.db";

pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create core schema",
            kind: MigrationKind::Up,
            sql: r#"
                CREATE TABLE systems (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    short_name TEXT NOT NULL UNIQUE,
                    folder_name TEXT NOT NULL,
                    extensions TEXT NOT NULL
                );

                CREATE TABLE roms (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    system_id INTEGER NOT NULL REFERENCES systems(id),
                    file_path TEXT NOT NULL UNIQUE,
                    filename TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    crc32_hash TEXT,
                    title TEXT NOT NULL,
                    region TEXT,
                    year INTEGER,
                    genre TEXT,
                    publisher TEXT,
                    description TEXT,
                    cover_art_path TEXT,
                    added_at TEXT NOT NULL DEFAULT (datetime('now')),
                    last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
                    missing INTEGER NOT NULL DEFAULT 0
                );
                CREATE INDEX idx_roms_system ON roms(system_id);
                CREATE INDEX idx_roms_title ON roms(title);
                CREATE INDEX idx_roms_hash ON roms(crc32_hash);

                CREATE TABLE collections (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    description TEXT,
                    created_at TEXT NOT NULL DEFAULT (datetime('now'))
                );

                CREATE TABLE collection_roms (
                    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
                    rom_id INTEGER NOT NULL REFERENCES roms(id) ON DELETE CASCADE,
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (collection_id, rom_id)
                );

                CREATE TABLE settings (
                    key TEXT PRIMARY KEY,
                    value TEXT
                );
            "#,
        },
        Migration {
            version: 2,
            description: "seed systems",
            kind: MigrationKind::Up,
            sql: r#"
                INSERT INTO systems (name, short_name, folder_name, extensions) VALUES
                    ('Nintendo Entertainment System', 'nes', 'nes', '.nes'),
                    ('Super Nintendo Entertainment System', 'snes', 'snes', '.sfc,.smc'),
                    ('Nintendo 64', 'n64', 'n64', '.n64,.z64,.v64'),
                    ('Game Boy', 'gb', 'gb', '.gb'),
                    ('Game Boy Color', 'gbc', 'gbc', '.gbc'),
                    ('Game Boy Advance', 'gba', 'gba', '.gba'),
                    ('Nintendo DS', 'nds', 'nds', '.nds'),
                    ('Sega Genesis / Mega Drive', 'genesis', 'genesis', '.md,.gen,.bin'),
                    ('Sega CD', 'segacd', 'segacd', '.iso,.cue,.chd'),
                    ('Sega Saturn', 'saturn', 'saturn', '.iso,.cue,.chd'),
                    ('Sega Dreamcast', 'dreamcast', 'dreamcast', '.cdi,.gdi,.chd'),
                    ('Sony PlayStation', 'psx', 'psx', '.iso,.cue,.bin,.chd,.pbp'),
                    ('Sony PlayStation 2', 'ps2', 'ps2', '.iso,.chd'),
                    ('Sony PSP', 'psp', 'psp', '.iso,.cso'),
                    ('Arcade (MAME)', 'arcade', 'arcade', '.zip,.chd'),
                    ('TurboGrafx-16', 'tg16', 'tg16', '.pce'),
                    ('Atari 2600', 'atari2600', 'atari2600', '.a26,.bin');
            "#,
        },
        Migration {
            version: 3,
            description: "expand chd coverage and add missing chd systems",
            kind: MigrationKind::Up,
            sql: r#"
                UPDATE systems SET extensions = '.iso,.cso,.chd' WHERE short_name = 'psp';
                UPDATE systems SET extensions = '.pce,.iso,.cue,.chd' WHERE short_name = 'tg16';

                INSERT INTO systems (name, short_name, folder_name, extensions) VALUES
                    ('Panasonic 3DO', '3do', '3do', '.iso,.chd,.cue'),
                    ('Amiga CD32', 'cd32', 'cd32', '.iso,.chd,.cue');
            "#,
        },
        Migration {
            version: 4,
            description: "add system category, description, tgdb platform id",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE systems ADD COLUMN category TEXT NOT NULL DEFAULT 'console';
                ALTER TABLE systems ADD COLUMN description TEXT NOT NULL DEFAULT '';
                ALTER TABLE systems ADD COLUMN tgdb_platform_id INTEGER;
            "#,
        },
        Migration {
            version: 5,
            description: "backfill system categories and descriptions, add PC platforms",
            kind: MigrationKind::Up,
            sql: r#"
                UPDATE systems SET category = 'console', description = 'Nintendo''s 8-bit home console that launched the modern console era in the West.' WHERE short_name = 'nes';
                UPDATE systems SET category = 'console', description = 'Nintendo''s 16-bit successor to the NES, known for landmark RPGs and platformers.' WHERE short_name = 'snes';
                UPDATE systems SET category = 'console', description = 'Nintendo''s 64-bit console, notable for pioneering 3D platformers on cartridges.' WHERE short_name = 'n64';
                UPDATE systems SET category = 'console', description = 'Sega''s 16-bit console and Nintendo''s main rival in the early 90s console wars.' WHERE short_name = 'genesis';
                UPDATE systems SET category = 'console', description = 'A CD-ROM add-on for the Genesis, extending it with full-motion video and larger games.' WHERE short_name = 'segacd';
                UPDATE systems SET category = 'console', description = 'Sega''s 32-bit successor to the Genesis, built around 2D power and early 3D titles.' WHERE short_name = 'saturn';
                UPDATE systems SET category = 'console', description = 'Sega''s final console, the first to ship with a built-in modem for online play.' WHERE short_name = 'dreamcast';
                UPDATE systems SET category = 'console', description = 'Sony''s first console, which helped popularize CD-based and 3D gaming.' WHERE short_name = 'psx';
                UPDATE systems SET category = 'console', description = 'Sony''s best-selling console ever, backward compatible with the original PlayStation.' WHERE short_name = 'ps2';
                UPDATE systems SET category = 'console', description = 'NEC''s 8/16-bit hybrid console, popular in Japan as the PC Engine.' WHERE short_name = 'tg16';
                UPDATE systems SET category = 'console', description = 'One of the earliest cartridge-based home consoles, defining early arcade-style gaming.' WHERE short_name = 'atari2600';
                UPDATE systems SET category = 'console', description = 'An early CD-based console built on the 3DO Interactive Multiplayer standard.' WHERE short_name = '3do';
                UPDATE systems SET category = 'console', description = 'Commodore''s CD-based console built on Amiga computer hardware.' WHERE short_name = 'cd32';

                UPDATE systems SET category = 'portable', description = 'Nintendo''s original handheld, famous for its long battery life and Tetris.' WHERE short_name = 'gb';
                UPDATE systems SET category = 'portable', description = 'A colorized successor to the Game Boy, backward compatible with original cartridges.' WHERE short_name = 'gbc';
                UPDATE systems SET category = 'portable', description = 'A more powerful 32-bit handheld capable of near-SNES quality games.' WHERE short_name = 'gba';
                UPDATE systems SET category = 'portable', description = 'Nintendo''s dual-screen touch handheld, one of the best-selling consoles ever.' WHERE short_name = 'nds';
                UPDATE systems SET category = 'portable', description = 'Sony''s first handheld, notable for UMD discs and near-PS2 level graphics.' WHERE short_name = 'psp';

                UPDATE systems SET category = 'arcade', description = 'Coin-operated arcade machines emulated collectively via MAME.' WHERE short_name = 'arcade';

                INSERT INTO systems (name, short_name, folder_name, extensions, category, description) VALUES
                    ('Commodore 64', 'c64', 'c64', '.d64,.t64,.crt', 'computer', 'An 8-bit home computer and one of the best-selling computers of all time.'),
                    ('MS-DOS', 'dos', 'dos', '.zip,.exe,.iso', 'computer', 'The command-line OS that powered PC gaming through the late 80s and 90s.'),
                    ('Commodore Amiga', 'amiga', 'amiga', '.adf,.lha,.hdf', 'computer', 'Commodore''s home computer, known for advanced graphics and sound for its era.'),
                    ('ZX Spectrum', 'zxspectrum', 'zxspectrum', '.tzx,.tap,.z80', 'computer', 'Sinclair''s 8-bit home computer, hugely popular in the UK gaming scene.'),
                    ('MSX', 'msx', 'msx', '.rom,.dsk,.cas', 'computer', 'A standardized home computer architecture popular in Japan and Europe.');
            "#,
        },
        Migration {
            version: 6,
            description: "align systems catalog with batocera's official systems list",
            kind: MigrationKind::Up,
            sql: r#"
                UPDATE systems SET short_name = 'megadrive', folder_name = 'megadrive', name = 'Sega Genesis / Mega Drive' WHERE short_name = 'genesis';
                UPDATE systems SET short_name = 'pcengine', folder_name = 'pcengine', name = 'PC Engine / TurboGrafx-16' WHERE short_name = 'tg16';
                UPDATE systems SET short_name = 'megacd', folder_name = 'megacd', name = 'Sega CD / Mega CD' WHERE short_name = 'segacd';
                UPDATE systems SET short_name = 'mame', folder_name = 'mame', name = 'MAME (Multiple Arcade Machine Emulator)' WHERE short_name = 'arcade';
                UPDATE systems SET short_name = 'amiga500', folder_name = 'amiga500', name = 'Amiga 500' WHERE short_name = 'amiga';
                UPDATE systems SET short_name = 'amigacd32', folder_name = 'amigacd32', name = 'Amiga CD32' WHERE short_name = 'cd32';
                UPDATE systems SET short_name = 'msx1', folder_name = 'msx1', name = 'Microsoft MSX1' WHERE short_name = 'msx';

                INSERT OR IGNORE INTO systems (name, short_name, folder_name, extensions, category, description) VALUES
                ('MAME (Multiple Arcade Machine Emulator)', 'mame', 'mame', '.zip,.chd', 'arcade', 'MAME (Multiple Arcade Machine Emulator) arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('FinalBurn Neo', 'fbneo', 'fbneo', '.zip,.chd', 'arcade', 'FinalBurn Neo arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Discrete Integrated Circuit Emulator', 'dice', 'dice', '.zip,.chd', 'arcade', 'Discrete Integrated Circuit Emulator arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('DAPHNE (Laserdisc Arcade)', 'daphne', 'daphne', '.zip,.chd', 'arcade', 'DAPHNE (Laserdisc Arcade) arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Singe (Laserdisc Arcade)', 'singe', 'singe', '.zip,.chd', 'arcade', 'Singe (Laserdisc Arcade) arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Namco System 22', 'namco22', 'namco22', '.zip,.chd', 'arcade', 'Namco System 22 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega Model 2', 'model2', 'model2', '.zip,.chd', 'arcade', 'Sega Model 2 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega Model 3', 'model3', 'model3', '.zip,.chd', 'arcade', 'Sega Model 3 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega NAOMI', 'naomi', 'naomi', '.zip,.chd', 'arcade', 'Sega NAOMI arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega Hikaru', 'hikaru', 'hikaru', '.zip,.chd', 'arcade', 'Sega Hikaru arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Gaelco 3D', 'gaelco', 'gaelco', '.zip,.chd', 'arcade', 'Gaelco 3D arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega NAOMI 2', 'naomi2', 'naomi2', '.zip,.chd', 'arcade', 'Sega NAOMI 2 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Namco System 246', 'namco2x6', 'namco2x6', '.zip,.chd', 'arcade', 'Namco System 246 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega Chihiro', 'chihiro', 'chihiro', '.zip,.chd', 'arcade', 'Sega Chihiro arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Triforce', 'triforce', 'triforce', '.zip,.chd', 'arcade', 'Triforce arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sammy Atomiswave', 'atomiswave', 'atomiswave', '.zip,.chd', 'arcade', 'Sammy Atomiswave arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Cave CV1000', 'cave3rd', 'cave3rd', '.zip,.chd', 'arcade', 'Cave CV1000 arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega System SP', 'systemsp', 'systemsp', '.zip,.chd', 'arcade', 'Sega System SP arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Sega Lindbergh', 'lindbergh', 'lindbergh', '.zip,.chd', 'arcade', 'Sega Lindbergh arcade hardware, emulated via Batocera/MAME-family cores.'),
                ('Pong', 'gong', 'gong', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Fairchild Channel F', 'channelf', 'channelf', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Magnavox Odyssey2 / Philips Videopac G7000', 'odyssey2', 'odyssey2', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Bally Astrocade', 'astrocade', 'astrocade', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('APF-MP1000', 'apfm1000', 'apfm1000', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Video Computer 4000', 'vc4000', 'vc4000', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Intellivision', 'intellivision', 'intellivision', '.int,.bin', 'console', 'A first/second-generation home console.'),
                ('Super Vision 8000', 'sv8000', 'sv8000', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Cassette Vision', 'cassettevision', 'cassettevision', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Atari 5200', 'atari5200', 'atari5200', '.a52', 'console', 'A first/second-generation home console.'),
                ('ColecoVision', 'colecovision', 'colecovision', '.col', 'console', 'A first/second-generation home console.'),
                ('Adventure Vision', 'advision', 'advision', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Vectrex', 'vectrex', 'vectrex', '.vec', 'console', 'A first/second-generation home console.'),
                ('CreatiVision', 'crvision', 'crvision', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Arcadia 2001', 'arcadia', 'arcadia', '.zip,.bin', 'console', 'A first/second-generation home console.'),
                ('Sega SG-1000', 'sg1000', 'sg1000', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Othello Multivision', 'multivision', 'multivision', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Philips Videopac+ G7400', 'videopacplus', 'videopacplus', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Casio PV-1000', 'pv1000', 'pv1000', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Casio PV-2000', 'pv2000', 'pv2000', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Compact Vision TV Boy', 'ctvboy', 'ctvboy', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Super Cassette Vision', 'scv', 'scv', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Sega Master System / Mark III', 'mastersystem', 'mastersystem', '.sms', 'console', 'A third-generation (8-bit) home console.'),
                ('Family Computer Disk System', 'fds', 'fds', '.fds', 'console', 'A third-generation (8-bit) home console.'),
                ('Atari 7800', 'atari7800', 'atari7800', '.a78', 'console', 'A third-generation (8-bit) home console.'),
                ('Socrates', 'socrates', 'socrates', '.zip,.bin', 'console', 'A third-generation (8-bit) home console.'),
                ('Sega Genesis / Mega Drive', 'megadrive', 'megadrive', '.md,.gen,.bin', 'console', 'A fourth-generation (16-bit) home console.'),
                ('PC Engine CD-ROM²', 'pcenginecd', 'pcenginecd', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('PC Engine SuperGrafx', 'supergrafx', 'supergrafx', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Neo Geo', 'neogeo', 'neogeo', '.zip', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Compact Disc Interactive', 'cdi', 'cdi', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Commodore CDTV', 'amigacdtv', 'amigacdtv', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Amstrad GX4000', 'gx4000', 'gx4000', '.zip,.bin', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Sega CD / Mega CD', 'megacd', 'megacd', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Super NES CD-ROM / SNES MSU-1', 'snes-msu1', 'snes-msu1', '.iso,.cue,.chd', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Sega Pico', 'pico', 'pico', '.zip,.bin', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Super Game Boy', 'sgb', 'sgb', '.sgb,.gb', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Super A''Can', 'supracan', 'supracan', '.zip,.bin', 'console', 'A fourth-generation (16-bit) home console.'),
                ('Atari Jaguar', 'jaguar', 'jaguar', '.j64,.jag', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('3DO Interactive Multiplayer', '3do', '3do', '.zip,.bin', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Amiga CD32', 'amigacd32', 'amigacd32', '.iso,.cue,.chd', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Sega 32X', 'sega32x', 'sega32x', '.32x', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('NEC PC-FX', 'pcfx', 'pcfx', '.iso,.cue,.chd', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Neo Geo CD', 'neogeocd', 'neogeocd', '.iso,.cue,.chd', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Casio Loopy', 'loopy', 'loopy', '.iso,.cue,.chd', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Virtual Boy', 'virtualboy', 'virtualboy', '.vb', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Satellaview', 'satellaview', 'satellaview', '.zip,.bin', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Atari Jaguar CD', 'jaguarcd', 'jaguarcd', '.iso,.cue,.chd', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('SuFami Turbo', 'sufami', 'sufami', '.zip,.bin', 'console', 'A fifth-generation (32-bit/early 3D) home console.'),
                ('Nintendo 64DD', 'n64dd', 'n64dd', '.ndd', 'console', 'A sixth-generation home console.'),
                ('Nintendo GameCube', 'gamecube', 'gamecube', '.iso,.gcm,.rvz', 'console', 'A sixth-generation home console.'),
                ('Microsoft Xbox', 'xbox', 'xbox', '.iso,.xbe', 'console', 'A sixth-generation home console.'),
                ('Plug and Play TV Games', 'tvgames', 'tvgames', '.zip,.bin', 'console', 'A sixth-generation home console.'),
                ('Sega Advanced Pico Beena', 'beena', 'beena', '.zip,.bin', 'console', 'A sixth-generation home console.'),
                ('V.Smile', 'vsmile', 'vsmile', '.zip,.bin', 'console', 'A sixth-generation home console.'),
                ('Microsoft Xbox 360', 'xbox360', 'xbox360', '.iso,.xex', 'console', 'A seventh-generation (HD era) home console.'),
                ('Nintendo Wii', 'wii', 'wii', '.iso,.wbfs,.rvz', 'console', 'A seventh-generation (HD era) home console.'),
                ('Sony PlayStation 3', 'ps3', 'ps3', '.iso,.pkg', 'console', 'A seventh-generation (HD era) home console.'),
                ('Nintendo Wii U', 'wiiu', 'wiiu', '.wud,.wux,.rpx', 'console', 'An eighth-generation home console.'),
                ('Sony PlayStation 4', 'ps4', 'ps4', '.iso,.pkg', 'console', 'An eighth-generation home console.'),
                ('Game & Watch', 'gameandwatch', 'gameandwatch', '.zip,.bin', 'portable', 'An early LCD-based handheld console.'),
                ('Handheld LCD Games', 'lcdgames', 'lcdgames', '.zip,.bin', 'portable', 'An early LCD-based handheld console.'),
                ('Game Pocket Computer', 'gamepock', 'gamepock', '.zip,.bin', 'portable', 'An early LCD-based handheld console.'),
                ('Atari Lynx', 'lynx', 'lynx', '.lnx', 'portable', 'A fourth-generation handheld console.'),
                ('Sega Game Gear', 'gamegear', 'gamegear', '.gg', 'portable', 'A fourth-generation handheld console.'),
                ('Gamate', 'gamate', 'gamate', '.zip,.bin', 'portable', 'A fourth-generation handheld console.'),
                ('Game Master', 'gmaster', 'gmaster', '.zip,.bin', 'portable', 'A fourth-generation handheld console.'),
                ('Watara Supervision', 'supervision', 'supervision', '.zip,.bin', 'portable', 'A fourth-generation handheld console.'),
                ('Mega Duck / Cougar Boy', 'megaduck', 'megaduck', '.zip,.bin', 'portable', 'A fourth-generation handheld console.'),
                ('Game.com', 'gamecom', 'gamecom', '.zip,.bin', 'portable', 'A fifth-generation handheld console.'),
                ('Game Boy Color', 'gbc', 'gbc', '.gbc', 'portable', 'A fifth-generation handheld console.'),
                ('Neo Geo Pocket', 'ngp', 'ngp', '.ngp', 'portable', 'A fifth-generation handheld console.'),
                ('Dreamcast VMU', 'vemulator', 'vemulator', '.zip,.bin', 'portable', 'A fifth-generation handheld console.'),
                ('Neo Geo Pocket Color', 'ngpc', 'ngpc', '.ngc', 'portable', 'A fifth-generation handheld console.'),
                ('WonderSwan', 'wswan', 'wswan', '.ws', 'portable', 'A fifth-generation handheld console.'),
                ('WonderSwan Color', 'wswanc', 'wswanc', '.wsc', 'portable', 'A fifth-generation handheld console.'),
                ('Pokémon Mini', 'pokemini', 'pokemini', '.zip,.bin', 'portable', 'A sixth-generation handheld console.'),
                ('GP32', 'gp32', 'gp32', '.zip,.bin', 'portable', 'A sixth-generation handheld console.'),
                ('Sony PSP', 'psp', 'psp', '.iso,.cso,.chd', 'portable', 'A seventh-generation handheld console.'),
                ('Nintendo 3DS', '3ds', '3ds', '.3ds,.cia', 'portable', 'An eighth-generation handheld console.'),
                ('PlayStation Vita', 'psvita', 'psvita', '.vpk', 'portable', 'An eighth-generation handheld console.'),
                ('PDP-1', 'pdp1', 'pdp1', '.zip,.rom,.dsk', 'computer', 'PDP-1, a home computer platform.'),
                ('Apple II', 'apple2', 'apple2', '.dsk,.po,.nib', 'computer', 'Apple II, a home computer platform.'),
                ('Commodore PET', 'pet', 'pet', '.zip,.rom,.dsk', 'computer', 'Commodore PET, a home computer platform.'),
                ('TRS-80', 'trs80', 'trs80', '.zip,.rom,.dsk', 'computer', 'TRS-80, a home computer platform.'),
                ('Sharp MZ-80K', 'mz80k', 'mz80k', '.zip,.rom,.dsk', 'computer', 'Sharp MZ-80K, a home computer platform.'),
                ('Atari 800', 'atari800', 'atari800', '.zip,.rom,.dsk', 'computer', 'Atari 800, a home computer platform.'),
                ('Acorn Atom', 'atom', 'atom', '.zip,.rom,.dsk', 'computer', 'Acorn Atom, a home computer platform.'),
                ('TI-99/4', 'ti99', 'ti99', '.zip,.rom,.dsk', 'computer', 'TI-99/4, a home computer platform.'),
                ('NEC PC-8001', 'pc80', 'pc80', '.zip,.rom,.dsk', 'computer', 'NEC PC-8001, a home computer platform.'),
                ('Commodore VIC-20', 'c20', 'c20', '.zip,.rom,.dsk', 'computer', 'Commodore VIC-20, a home computer platform.'),
                ('TRS-80 Color Computer', 'coco', 'coco', '.zip,.rom,.dsk', 'computer', 'TRS-80 Color Computer, a home computer platform.'),
                ('NEC PC-6000', 'pc60', 'pc60', '.zip,.rom,.dsk', 'computer', 'NEC PC-6000, a home computer platform.'),
                ('NEC PC-8800', 'pc88', 'pc88', '.zip,.rom,.dsk', 'computer', 'NEC PC-8800, a home computer platform.'),
                ('Sinclair ZX81', 'zx81', 'zx81', '.zip,.rom,.dsk', 'computer', 'Sinclair ZX81, a home computer platform.'),
                ('BBC Micro / Master / Archimedes', 'bbcmicro', 'bbcmicro', '.ssd,.dsd', 'computer', 'BBC Micro / Master / Archimedes, a home computer platform.'),
                ('Sharp X1', 'x1', 'x1', '.zip,.rom,.dsk', 'computer', 'Sharp X1, a home computer platform.'),
                ('NEC PC-9800', 'pc98', 'pc98', '.zip,.rom,.dsk', 'computer', 'NEC PC-9800, a home computer platform.'),
                ('Fujitsu Micro 7', 'fm7', 'fm7', '.zip,.rom,.dsk', 'computer', 'Fujitsu Micro 7, a home computer platform.'),
                ('Tomy Tutor', 'tutor', 'tutor', '.zip,.rom,.dsk', 'computer', 'Tomy Tutor, a home computer platform.'),
                ('Colour Genie', 'cgenie', 'cgenie', '.zip,.rom,.dsk', 'computer', 'Colour Genie, a home computer platform.'),
                ('Sharp MZ-700', 'mz700', 'mz700', '.zip,.rom,.dsk', 'computer', 'Sharp MZ-700, a home computer platform.'),
                ('Sharp MZ-2000', 'mz2000', 'mz2000', '.zip,.rom,.dsk', 'computer', 'Sharp MZ-2000, a home computer platform.'),
                ('Acorn Electron', 'electron', 'electron', '.zip,.rom,.dsk', 'computer', 'Acorn Electron, a home computer platform.'),
                ('Camputers Lynx', 'camplynx', 'camplynx', '.zip,.rom,.dsk', 'computer', 'Camputers Lynx, a home computer platform.'),
                ('Microsoft MSX2', 'msx2', 'msx2', '.rom,.dsk,.cas', 'computer', 'Microsoft MSX2, a home computer platform.'),
                ('Coleco Adam', 'adam', 'adam', '.zip,.rom,.dsk', 'computer', 'Coleco Adam, a home computer platform.'),
                ('Spectravideo', 'spectravideo', 'spectravideo', '.zip,.rom,.dsk', 'computer', 'Spectravideo, a home computer platform.'),
                ('Bandai RX-78', 'rx78', 'rx78', '.zip,.rom,.dsk', 'computer', 'Bandai RX-78, a home computer platform.'),
                ('Sega SC-3000', 'sc3000', 'sc3000', '.zip,.rom,.dsk', 'computer', 'Sega SC-3000, a home computer platform.'),
                ('TRS-80 MC-10', 'mc10', 'mc10', '.zip,.rom,.dsk', 'computer', 'TRS-80 MC-10, a home computer platform.'),
                ('Dragon 64', 'dragon64', 'dragon64', '.zip,.rom,.dsk', 'computer', 'Dragon 64, a home computer platform.'),
                ('Amstrad CPC', 'amstradcpc', 'amstradcpc', '.dsk,.cdt', 'computer', 'Amstrad CPC, a home computer platform.'),
                ('Macintosh 128K', 'macintosh', 'macintosh', '.zip,.rom,.dsk', 'computer', 'Macintosh 128K, a home computer platform.'),
                ('Thomson MO/TO Series', 'thomson', 'thomson', '.zip,.rom,.dsk', 'computer', 'Thomson MO/TO Series, a home computer platform.'),
                ('Commodore Plus/4', 'cplus4', 'cplus4', '.zip,.rom,.dsk', 'computer', 'Commodore Plus/4, a home computer platform.'),
                ('Laser 310', 'laser310', 'laser310', '.zip,.rom,.dsk', 'computer', 'Laser 310, a home computer platform.'),
                ('Oric Atmos', 'oricatmos', 'oricatmos', '.zip,.rom,.dsk', 'computer', 'Oric Atmos, a home computer platform.'),
                ('Sharp MZ-800', 'mz800', 'mz800', '.zip,.rom,.dsk', 'computer', 'Sharp MZ-800, a home computer platform.'),
                ('Atari ST', 'atarist', 'atarist', '.st,.msa', 'computer', 'Atari ST, a home computer platform.'),
                ('Commodore 128', 'c128', 'c128', '.zip,.rom,.dsk', 'computer', 'Commodore 128, a home computer platform.'),
                ('Enterprise', 'enterprise', 'enterprise', '.zip,.rom,.dsk', 'computer', 'Enterprise, a home computer platform.'),
                ('Amstrad PCW', 'pcw', 'pcw', '.zip,.rom,.dsk', 'computer', 'Amstrad PCW, a home computer platform.'),
                ('Elektronika BK', 'bk', 'bk', '.zip,.rom,.dsk', 'computer', 'Elektronika BK, a home computer platform.'),
                ('Sharp MZ-2500', 'mz2500', 'mz2500', '.zip,.rom,.dsk', 'computer', 'Sharp MZ-2500, a home computer platform.'),
                ('Apple IIGS', 'apple2gs', 'apple2gs', '.2mg,.po', 'computer', 'Apple IIGS, a home computer platform.'),
                ('Sega AI Computer', 'segaai', 'segaai', '.zip,.rom,.dsk', 'computer', 'Sega AI Computer, a home computer platform.'),
                ('Videoton TVC', 'tvc', 'tvc', '.zip,.rom,.dsk', 'computer', 'Videoton TVC, a home computer platform.'),
                ('Acorn Archimedes', 'archimedes', 'archimedes', '.zip,.rom,.dsk', 'computer', 'Acorn Archimedes, a home computer platform.'),
                ('Atari XEGS', 'xegs', 'xegs', '.zip,.rom,.dsk', 'computer', 'Atari XEGS, a home computer platform.'),
                ('Sharp X68000', 'x68000', 'x68000', '.dim,.d88', 'computer', 'Sharp X68000, a home computer platform.'),
                ('Microsoft MSX2+', 'msx2plus', 'msx2plus', '.rom,.dsk,.cas', 'computer', 'Microsoft MSX2+, a home computer platform.'),
                ('FM Towns', 'fmtowns', 'fmtowns', '.cue,.chd', 'computer', 'FM Towns, a home computer platform.'),
                ('SAM Coupé', 'samcoupe', 'samcoupe', '.dsk', 'computer', 'SAM Coupé, a home computer platform.'),
                ('Amiga 1200', 'amiga1200', 'amiga1200', '.adf,.lha,.hdf', 'computer', 'Amiga 1200, a home computer platform.'),
                ('Tandy Video Information System', 'vis', 'vis', '.zip,.rom,.dsk', 'computer', 'Tandy Video Information System, a home computer platform.'),
                ('Microsoft MSX turboR', 'msxturbor', 'msxturbor', '.rom,.dsk,.cas', 'computer', 'Microsoft MSX turboR, a home computer platform.'),
                ('Commander X16', 'commanderx16', 'commanderx16', '.zip,.rom,.dsk', 'computer', 'Commander X16, a home computer platform.');
            "#,
        },
        Migration {
            version: 7,
            description: "add screenscraper platform id, clear tgdb ids matched by the old buggy substring matcher",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE systems ADD COLUMN screenscraper_platform_id INTEGER;
                UPDATE systems SET tgdb_platform_id = NULL;
            "#,
        },
        Migration {
            version: 8,
            description: "add system image path for console card art",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE systems ADD COLUMN image_path TEXT;
            "#,
        },
        Migration {
            version: 9,
            description: "add system aliases for robust folder-name matching",
            kind: MigrationKind::Up,
            sql: r#"
                ALTER TABLE systems ADD COLUMN aliases TEXT NOT NULL DEFAULT '';

                UPDATE systems SET aliases = 'nintendo,famicom,fc,nintendoentertainmentsystem,nintendofamicom,nes' WHERE short_name = 'nes';
                UPDATE systems SET aliases = 'superfamicom,sfc,supernintendo,supernintendoentertainmentsystem,sfamicom,snes' WHERE short_name = 'snes';
                UPDATE systems SET aliases = 'nintendo64,ultra64,n64,nintendo64us,n64eu' WHERE short_name = 'n64';
                UPDATE systems SET aliases = 'gameboy,dmg,gb,nintendogameboy,gameboyoriginal' WHERE short_name = 'gb';
                UPDATE systems SET aliases = 'gameboycolor,gbc,cgb,nintendogameboycolor,colorgameboy' WHERE short_name = 'gbc';
                UPDATE systems SET aliases = 'gameboyadvance,gba,agb,nintendogba,gbadvance' WHERE short_name = 'gba';
                UPDATE systems SET aliases = 'nintendods,ds,nds,nintendodualscreen,dualscreen' WHERE short_name = 'nds';
                UPDATE systems SET aliases = 'gc,ngc,nintendogamecube,dol,gamecube,cube' WHERE short_name = 'gamecube';
                UPDATE systems SET aliases = 'rvl,nintendowii,wii,nintendorevolution,revolution' WHERE short_name = 'wii';
                UPDATE systems SET aliases = 'wup,nintendowiiu,wiiu,wii u,wiiuemu' WHERE short_name = 'wiiu';
                UPDATE systems SET aliases = 'genesis,md,smd,segagenesis,segamegadrive,megadrive' WHERE short_name = 'megadrive';
                UPDATE systems SET aliases = 'segacd,mcd,scd,segamegacd,megacd,megadrivecd' WHERE short_name = 'megacd';
                UPDATE systems SET aliases = 'sms,segamastersystem,segamarkiii,markiii,mastersystem,segasms' WHERE short_name = 'mastersystem';
                UPDATE systems SET aliases = 'gg,segagamegear,gamegear,segagg,handheldsega' WHERE short_name = 'gamegear';
                UPDATE systems SET aliases = 'segasaturn,ss,saturn,sega ss,saturnjp' WHERE short_name = 'saturn';
                UPDATE systems SET aliases = 'dc,segadreamcast,dreamcast,segadc,katana' WHERE short_name = 'dreamcast';
                UPDATE systems SET aliases = '32x,genesis32x,megadrive32x,sega32x,supr32x' WHERE short_name = 'sega32x';
                UPDATE systems SET aliases = 'ngh,neogeoaes,aes,neogeo,snkneogeo' WHERE short_name = 'neogeo';
                UPDATE systems SET aliases = 'ngcd,neogeocd,neogeocdz,snkneogeocd,neocd' WHERE short_name = 'neogeocd';
                UPDATE systems SET aliases = 'ps1,psone,playstation,playstation1,sonyplaystation,ps,psx' WHERE short_name = 'psx';
                UPDATE systems SET aliases = 'playstation2,sonyplaystation2,ps2,ps 2,playstation ii' WHERE short_name = 'ps2';
                UPDATE systems SET aliases = 'playstation3,sonyplaystation3,ps3,ps 3,playstation iii' WHERE short_name = 'ps3';
                UPDATE systems SET aliases = 'playstation4,sonyplaystation4,ps4,ps 4,playstation iv' WHERE short_name = 'ps4';
                UPDATE systems SET aliases = 'playstationportable,psp,sonypsp,ppsspp,sony psp' WHERE short_name = 'psp';
                UPDATE systems SET aliases = 'vita,playstationvita,psvita,sonyvita,ps vita' WHERE short_name = 'psvita';
                UPDATE systems SET aliases = 'msxbox,microsoftxbox,xbox,originalxbox,xboxclassic' WHERE short_name = 'xbox';
                UPDATE systems SET aliases = 'x360,microsoftxbox360,xbox360,xbox 360,xbox360emu' WHERE short_name = 'xbox360';
                UPDATE systems SET aliases = 'turbografx,turbografx16,tg16,pce,necpcengine,pcengine' WHERE short_name = 'pcengine';
                UPDATE systems SET aliases = 'turbografxcd,tgcd,pcecd,pcenginecd,tg16cd,turbocd' WHERE short_name = 'pcenginecd';
                UPDATE systems SET aliases = 'arcade,mame,mamearcade,arcademame,jamma' WHERE short_name = 'mame';
                UPDATE systems SET aliases = 'finalburnneo,fba,fba2012,fbneo,finalburn' WHERE short_name = 'fbneo';
                UPDATE systems SET aliases = 'vcs,atarivcs,2600,atari2600,atarivideocomputersystem' WHERE short_name = 'atari2600';
                UPDATE systems SET aliases = '5200,atari5200,atarisupersystem,atari 5200,supersystem' WHERE short_name = 'atari5200';
                UPDATE systems SET aliases = '7800,atari7800,atari 7800,atariprosystem,prosystem' WHERE short_name = 'atari7800';
                UPDATE systems SET aliases = 'atarijaguar,jag,jaguar,atari jaguar,jaguar64bit' WHERE short_name = 'jaguar';
                UPDATE systems SET aliases = 'atarijaguarcd,jagcd,jaguarcd,jaguar cd,jagcdrom' WHERE short_name = 'jaguarcd';
                UPDATE systems SET aliases = 'atarilynx,lynx,atari lynx,handheldlynx,lynxportable' WHERE short_name = 'lynx';
                UPDATE systems SET aliases = 'commodore64,c64,commodore 64,c64emu,cbm64' WHERE short_name = 'c64';
                UPDATE systems SET aliases = 'amiga,commodoreamiga,amiga500,amiga 500,cbmamiga' WHERE short_name = 'amiga500';
                UPDATE systems SET aliases = 'cd32,amigacd32,amiga cd32,commodorecd32,cd32console' WHERE short_name = 'amigacd32';
                UPDATE systems SET aliases = 'cdtv,amigacdtv,amiga cdtv,commodorecdtv,cdtvconsole' WHERE short_name = 'amigacdtv';
                UPDATE systems SET aliases = 'msx,microsoftmsx,msx1,msx 1,msxcomputer' WHERE short_name = 'msx1';
                UPDATE systems SET aliases = 'msx2,msx 2,microsoftmsx2,msxii,msx2computer' WHERE short_name = 'msx2';
                UPDATE systems SET aliases = 'spectrum,zx,sinclair,sinclairzxspectrum,zxspectrum,speccy' WHERE short_name = 'zxspectrum';
                UPDATE systems SET aliases = 'msdos,pcdos,dosbox,dos,ibmpc,pcgames' WHERE short_name = 'dos';
                UPDATE systems SET aliases = 'atariST,st,atarist,atari st,atarisixteenbit' WHERE short_name = 'atarist';
                UPDATE systems SET aliases = 'panasonic3do,3doInteractive,3do,3do interactive multiplayer,panasonicrealtwin' WHERE short_name = '3do';
                UPDATE systems SET aliases = 'necpcfx,pcfx,nec pc-fx,pc fx,pcfxconsole' WHERE short_name = 'pcfx';
                UPDATE systems SET aliases = 'philipscdi,cdi,cd-i,philips cd-i,compactdiscinteractive' WHERE short_name = 'cdi';
                UPDATE systems SET aliases = 'appleii,a2,apple2,apple ii,appleiicomputer' WHERE short_name = 'apple2';
            "#,
        },
        Migration {
            version: 10,
            description: "add sync folders table",
            kind: MigrationKind::Up,
            sql: r#"
                CREATE TABLE sync_folders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    path TEXT NOT NULL UNIQUE,
                    last_synced_at TEXT
                );
            "#,
        },
    ]
}
