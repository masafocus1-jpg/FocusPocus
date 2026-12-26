// «Фокус»: синие против красных и бот-помощник в чате. Всё в этом одном файле.
//
//   /start          включить помощника (каждый включает себе сам)
//   фокус вопрос    спросить
//   /stop           выключить
//
// Это не нейросеть: у режимов нет выхода в интернет. Ключи сюда не вставляй.
import * as API from 'pixel_combats/room';
import { Color } from 'pixel_combats/basic';

// =============== НАСТРОЙКИ И ОТВЕТЫ: это можно менять ===============

const ANSWER_SECONDS = 20; // сколько секунд ответ висит вверху экрана

// ask: на какие слова отвечать (звёздочка значит «любое окончание»)
// say: что отвечать, в [ ] можно несколько вариантов; {nick} заменится на ник
const ANSWERS = [
	{ ask: ['привет*', 'здравств*', 'здаров*', 'хай', 'салют', 'ку'],
		say: ['Привет, {nick}! Спрашивай.', 'Здравствуй, {nick}! Чем помочь?'] },
	{ ask: ['как дела', 'как жизнь', 'как настроение'],
		say: ['Отлично, жду вопросы! А у тебя?', 'Всё по кубикам. Как сам?'] },
	{ ask: ['кто ты', 'ты кто', 'как тебя зовут', 'ты бот', 'ты нейросеть'],
		say: 'Я Фокус, бот этого режима. Отвечаю по своей базе, я не нейросеть.' },
	{ ask: ['помощь', 'помоги', 'что ты умеешь', 'команды', 'help'],
		say: 'Спроси: 12*8, монетка, кубик, число от 1 до 50, кто в комнате, анекдот, оружие' },
	{ ask: ['что за режим', 'этот режим'],
		say: 'Синие против красных и помощник в чате. Пиши: фокус и вопрос.' },
	{ ask: ['режим*'],
		say: 'В игре есть бои красных с синими, стройка своих карт и зомби-выживание.' },
	{ ask: ['оруж*', 'пушк*'],
		say: 'В Pixel Combats 2 есть автоматы, пулемёты и дробовики.' },
	{ ask: ['анекдот*', 'шутк*', 'пошути', 'рассмеши*'],
		say: [
			'Снайпер час сидел в засаде. Враг всё это время строил себе дом.',
			'Пулемётчик не промахивается. Он просто украшает стены дырками.',
			'В кубическом мире даже круглый отличник квадратный.',
			'Строитель построил крепость без двери. Очень надёжно: сам не выйдет.'
		] },
	{ ask: ['кто лучш*', 'кто крут*'],
		say: 'Конечно ты, {nick}. Но потренироваться не помешает.' },
	{ ask: ['спасибо', 'спс', 'благодар*'],
		say: ['Пожалуйста!', 'Всегда рад, {nick}.'] },
	{ ask: ['пока', 'до свидания', 'бб'],
		say: 'Пока, {nick}! Выключить меня: /stop' }
];

// =============== КОД РЕЖИМА ===============

const ACTIVE = 'FocusActive';    // свойство игрока: включён ли помощник
const HIDE_TIMER = 'FocusHide';  // таймер игрока: убрать ответ с экрана

const TEXT_JOIN = 'Выбери команду и напиши в чат /start';
const TEXT_HELLO = 'Фокус включён!\nСпроси так: фокус и вопрос.\nНапример: фокус 12*8';
const TEXT_STARTED = 'Фокус включён! Пиши: фокус и вопрос. Что он умеет: фокус помощь';
const TEXT_LISTEN = 'Фокус слушает: напиши фокус и вопрос';
const TEXT_STOPPED = 'Фокус выключен. Включить снова: /start';
const TEXT_NOT_STARTED = 'Сначала напиши в чат /start';
const UNKNOWN = 'Пока не знаю ответа. Напиши: фокус помощь';

// Части запускаются по отдельности: если одна сломается, остальные заработают,
// а на экране появится окно с ошибкой.
part('команды', function () {
	API.Teams.Add('Blue', 'Teams/Blue', new Color(0, 0, 1, 0));
	API.Teams.Add('Red', 'Teams/Red', new Color(1, 0, 0, 0));
	API.Teams.Get('Blue').Spawns.SpawnPointsGroups.Add(1);
	API.Teams.Get('Red').Spawns.SpawnPointsGroups.Add(2);
	API.Teams.OnRequestJoinTeam.Add(function (player, team) {
		team.Add(player);
	});
	API.Teams.OnPlayerChangeTeam.Add(function (player) {
		if (player.Team) player.Spawns.Spawn();
	});
});

part('возрождение', function () {
	API.Spawns.GetContext().RespawnTime.Value = 3;
});

part('подсказка', function () {
	API.Ui.GetContext().Hint.Value = TEXT_JOIN;
});

part('окна', function () {
	API.room.PopupsEnable = true; // можно только при запуске
});

part('чат', function () {
	API.Chat.OnMessage.Add(function (message) {
		try {
			if (!message.Text || message.Sender === 0) return; // 0: сообщение сервера
			const player = API.Players.GetByRoomId(message.Sender);
			if (player) onMessage(player, message.Text.trim());
		} catch (e) {
			report('сообщение', e);
		}
	});
});

part('таймер', function () {
	API.Timers.OnPlayerTimer.Add(function (timer) {
		try {
			if (timer.Id !== HIDE_TIMER) return;
			const player = timer.Player;
			if (!player || !API.Players.GetByRoomId(player.IdInRoom)) return; // уже вышел
			if (player.Properties.Get(ACTIVE).Value === true) player.Ui.Hint.Value = TEXT_LISTEN;
			else player.Ui.Hint.Reset(); // снова общая подсказка комнаты
		} catch (e) {
			report('таймер', e);
		}
	});
});

// длинные вопросы: эта настройка есть только с версии игры 1.806
part('длина сообщений', function () {
	const settings = API.contextedProperties.GetContext();
	if (settings.ChatMaxLength !== undefined) settings.ChatMaxLength.Value = 140;
});

function part(name, setup) {
	try {
		setup();
	} catch (e) {
		report(name, e);
	}
}

// окно с ошибкой, чтобы её можно было сфотографировать и прислать
function report(where, error) {
	try {
		API.msg.Show(String(error), 'Фокус, ошибка: ' + where);
	} catch (ignored) { }
}

// ---------- чат ----------

function onMessage(player, text) {
	const command = text.toLowerCase().replace(/\s+/g, ''); // «/ Start» тоже подойдёт
	const active = player.Properties.Get(ACTIVE);

	if (command === '/start' || command === '/старт') {
		active.Value = true;
		show(player, TEXT_STARTED);
		popup(player, TEXT_HELLO);
		return;
	}
	if (command === '/stop' || command === '/стоп') {
		active.Value = false;
		show(player, TEXT_STOPPED);
		return;
	}

	const question = readQuestion(text);
	if (question === null) return; // обычное сообщение, не для Фокуса
	if (active.Value !== true) {
		show(player, TEXT_NOT_STARTED);
		return;
	}

	const names = [];
	for (const other of API.Players.All) names.push(other.NickName);
	show(player, 'Фокус: ' + reply(question, player.NickName, names));
}

function show(player, text) {
	player.Ui.Hint.Value = text;
	API.Timers.GetContext(player).Get(HIDE_TIMER).Restart(ANSWER_SECONDS);
}

function popup(player, text) {
	try {
		player.PopUp(text);
	} catch (e) {
		report('окно', e);
	}
}

// ---------- как Фокус находит ответ ----------

// вопрос, если сообщение начинается со слова «фокус», иначе null
function readQuestion(text) {
	const lower = text.toLowerCase();
	if (lower.indexOf('фокус') !== 0) return null;
	const rest = text.slice('фокус'.length);
	if (/^[а-яёa-z]/i.test(rest)) return null; // «фокусник»: другое слово
	return rest.replace(/^[\s,:;.!]+/, '').replace(/^[—–-]\s+/, '').trim();
}

function reply(question, nick, names) {
	if (!question) return 'Напиши вопрос после слова «фокус», например: фокус 12*8';
	const name = nick || 'игрок';
	return fromMath(question) || fromAnswers(question, name) || fromCommands(question, name, names) || UNKNOWN;
}

function normalize(text) {
	return String(text).toLowerCase().replace(/ё/g, 'е');
}

function toWords(text) {
	return normalize(text).split(/[^a-zа-я0-9]+/).filter(Boolean);
}

// слово со звёздочкой на конце совпадает с любым окончанием
function hasWord(words, pattern) {
	const isPrefix = pattern.charAt(pattern.length - 1) === '*';
	const stem = isPrefix ? pattern.slice(0, -1) : pattern;
	for (const word of words) {
		if (isPrefix ? word.indexOf(stem) === 0 : word === stem) return true;
	}
	return false;
}

function fromAnswers(question, nick) {
	const words = toWords(question);
	let best = null;
	let bestLength = 0; // чем длиннее совпавшая фраза, тем точнее ответ
	for (const entry of ANSWERS) {
		for (const phrase of entry.ask) {
			const parts = normalize(phrase).split(/\s+/).filter(Boolean);
			if (!parts.every(function (item) { return hasWord(words, item); })) continue;
			if (phrase.length > bestLength) {
				best = entry;
				bestLength = phrase.length;
			}
		}
	}
	if (!best) return '';
	return pick(best.say).replace(/\{nick\}/g, function () { return nick; });
}

function fromCommands(question, nick, names) {
	const words = toWords(question);
	const has = function (pattern) { return hasWord(words, pattern); };

	if (has('монет*')) return pick(['Орёл!', 'Решка!']);
	if (has('кубик*')) return 'На кубике выпало ' + randomInt(1, 6);

	const range = /от\s+(-?\d+)\s+до\s+(-?\d+)/.exec(normalize(question));
	if (range || (has('числ*') && (has('случайн*') || has('загадай') || has('любое')))) {
		const a = range ? Number(range[1]) : 1;
		const b = range ? Number(range[2]) : 100;
		return 'Выпало число ' + randomInt(Math.min(a, b), Math.max(a, b));
	}

	if (has('да') && has('или') && has('нет')) return pick(['Да!', 'Нет!', 'Скорее да.', 'Скорее нет.']);

	if (has('сколько') && (has('игрок*') || has('нас') || has('человек') || has('людей'))) {
		return 'Игроков в комнате: ' + names.length;
	}
	if (has('кто') && (has('комнате') || has('тут') || has('здесь') || has('играет') || has('онлайн'))) {
		const shown = names.slice(0, 5).join(', ');
		return 'Сейчас тут: ' + shown + (names.length > 5 ? ' и ещё ' + (names.length - 5) : '');
	}
	if ((has('мой') && has('ник')) || (has('меня') && has('зовут'))) return 'Твой ник: ' + nick;

	return '';
}

// ---------- математика: + - * / и скобки ----------

function fromMath(question) {
	const expression = question
		.toLowerCase()
		.replace(/^(сколько будет|посчитай|реши|вычисли|чему равно|сколько)\s*/, '')
		.replace(/[=?!.\s]+$/, '')
		// действия словами: «5 умножить на 6»
		.replace(/\s*плюс\s*/g, '+')
		.replace(/\s*минус\s*/g, '-')
		.replace(/\s*(умножить|помножить)( на)?\s*/g, '*')
		.replace(/\s*(разделить|поделить|делить)( на)?\s*/g, '/');
	// только цифры и знаки, и хотя бы одно действие между числами
	if (!/^[\d\s.,+\-*\/×÷:()хx]+$/.test(expression)) return '';
	if (!/[\d)]\s*[+\-*\/×÷:хx]/.test(expression)) return '';
	try {
		return expression + ' = ' + formatNumber(calculate(expression));
	} catch (e) {
		if (e.message === 'zero') return 'На ноль делить нельзя.';
		return 'Не получилось посчитать. Пример: фокус (2+3)*4';
	}
}

// свой разбор выражения, чтобы не выполнять текст из чата как код
function calculate(source) {
	const s = source
		.replace(/\s+/g, '')
		.replace(/,/g, '.')
		.replace(/[×хx]/g, '*')
		.replace(/[÷:]/g, '/');
	let i = 0;

	function sum() {
		let value = product();
		while (s[i] === '+' || s[i] === '-') {
			const operator = s[i++];
			const next = product();
			value = operator === '+' ? value + next : value - next;
		}
		return value;
	}

	function product() {
		let value = factor();
		while (s[i] === '*' || s[i] === '/') {
			const operator = s[i++];
			const next = factor();
			if (operator === '/' && next === 0) throw new Error('zero');
			value = operator === '*' ? value * next : value / next;
		}
		return value;
	}

	function factor() {
		if (s[i] === '-') { i++; return -factor(); }
		if (s[i] === '+') { i++; return factor(); }
		if (s[i] === '(') {
			i++;
			const value = sum();
			if (s[i++] !== ')') throw new Error('bracket');
			return value;
		}
		const match = /^\d+(\.\d+)?/.exec(s.slice(i));
		if (!match) throw new Error('number');
		i += match[0].length;
		return Number(match[0]);
	}

	const result = sum();
	if (i !== s.length || !isFinite(result)) throw new Error('syntax');
	return result;
}

function formatNumber(value) {
	const rounded = Math.abs(value) < 1e9 ? Math.round(value * 1e6) / 1e6 : value;
	return String(rounded === 0 ? 0 : rounded).replace('.', ',');
}

function randomInt(from, to) {
	return from + Math.floor(Math.random() * (to - from + 1));
}

function pick(value) {
	return Array.isArray(value) ? value[Math.floor(Math.random() * value.length)] : value;
}
