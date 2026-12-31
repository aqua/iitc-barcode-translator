// ==UserScript==
// @id             iitc-plugin-barcode-translator@breunigs
// @name           IITC plugin: translate barcode agent names
// @category       Info
// @version        1.1.0
// @namespace      https://github.com/jonatkins/ingress-intel-total-conversion
// @updateURL      https://storage.googleapis.com/gapcorner-public/barcode-translator.meta.js
// @downloadURL    https://storage.googleapis.com/gapcorner-public/barcode-translator.user.js
// @description    Translate barcode-style agent names into memorable ones
// @include        https://*.ingress.com/intel*
// @include        http://*.ingress.com/intel*
// @match          https://intel.ingress.com/*
// @match          https://*.ingress.com/intel*
// @match          http://*.ingress.com/intel*
// @include        https://*.ingress.com/mission/*
// @include        http://*.ingress.com/mission/*
// @match          https://*.ingress.com/mission/*
// @match          http://*.ingress.com/mission/*
// @grant          none
// ==/UserScript==

function wrapper(plugin_info) {
// ensure plugin framework is there, even if iitc is not yet loaded
if(typeof window.plugin !== 'function') window.plugin = function() {};

plugin_info.buildName = 'standalone';
plugin_info.dateTimeVersion = '@@VERSION@@';
plugin_info.pluginId = 'barcode-translator';

// PLUGIN START ////////////////////////////////////////////////////////

// use own namespace for plugin
window.plugin.barcodeTranslator = function() {};

window.plugin.barcodeTranslator.backend =
	'https://us-central1-ingress-barcodes.cloudfunctions.net';

window.plugin.barcodeTranslator.setupCallback = function() {
	console.log('barcode translator startup');
	$('<style>').prop("type", "text/css").html(''
    + '.translated-barcode {'
		+ '  font-style: italic;'
    + '}').appendTo('head');
	window.plugin.barcodeTranslator.barcodes = {};
	window.plugin.barcodeTranslator.awaitingLookup = {};
	window.plugin.barcodeTranslator.pendingLookup = [];
	window.plugin.barcodeTranslator.lookupStartTimer = null;
  window.addHook('portalDetailLoaded', window.plugin.barcodeTranslator.onPortalDetailLoaded);
  window.addHook('publicChatDataAvailable', window.plugin.barcodeTranslator.onPublicChatDataAvailable);
  window.addHook('factionChatDataAvailable', window.plugin.barcodeTranslator.onFactionChatDataAvailable);
  window.addHook('portalDetailsUpdated', window.plugin.barcodeTranslator.onPortalDetailsUpdated);
  window.addHook('nicknameClicked', window.plugin.barcodeTranslator.onNicknameClicked);
}

window.plugin.barcodeTranslator.startPendingLookups = function() {
	console.log('barcode translator: starting pending lookups on',
			window.plugin.barcodeTranslator.awaitingLookup);
	window.plugin.barcodeTranslator.lookupStartTimer = null;
	var names = [];
	$.each(window.plugin.barcodeTranslator.awaitingLookup, function(name, unused) {
		names.push(name);
	});
	window.plugin.barcodeTranslator.awaitingLookup = {};
	$.post(window.plugin.barcodeTranslator.backend + '/barcodemulti', {
		agents: names,
	}).done(function (resp) {
		$.each(resp, function(barcode, result) {
			barcode = barcode.toLowerCase();
			console.log(barcode, 'is', result.given_name);
			window.plugin.barcodeTranslator.barcodes[barcode] = result.given_name;
		});
		window.plugin.barcodeTranslator.onNewlyTranslatedBarcodes();
	}).fail(function(xhr, tstatus, thrown) {
		console.log('error looking up barcodes:', xhr.responseJSON);
	});
};

window.plugin.barcodeTranslator.onNewlyTranslatedBarcodes = function() {
	window.plugin.barcodeTranslator.updatePortalDetails();
	window.plugin.barcodeTranslator.updatePlayerTracker();
	window.plugin.barcodeTranslator.updatePublicChat();
	window.plugin.barcodeTranslator.updateFactionChat();
	window.plugin.barcodeTranslator.updateAlerts();
};

window.plugin.barcodeTranslator.onPortalDetailsUpdated = function() {
	window.plugin.barcodeTranslator.updatePortalDetails();
};

window.plugin.barcodeTranslator.updateBarcodeSpan = function(elem) {
	var barcode = $(this).text().toLowerCase();
	var given = window.plugin.barcodeTranslator.barcodes[barcode.toLowerCase()];
	if (given) {
		$(this).
			text(given).
			addClass("translated-barcode").attr('title', given + ', from barcode ' + barcode);
	}
};

window.plugin.barcodeTranslator._modInstalledRE = /Installed by: ([il1]+)$/im;
window.plugin.barcodeTranslator.updateBarcodeModTitle = function(elem) {
	var title = $(this).attr('title');
	title = title.replace(window.plugin.barcodeTranslator._modInstalledRE,
			function(m, p1, offset, string) {
		var given = window.plugin.barcodeTranslator.barcodes[p1.toLowerCase()];
		if (!given) {
			return m;
		}
		return 'Installed by: ' + given + ' (barcode ' + p1 + ')';
	});
	$(this).attr('title', title);
};

window.plugin.barcodeTranslator.updatePortalDetails = function() {
	$('#randdetails span, #resodetails span').filter(function() {
		return window.plugin.barcodeTranslator.isBarcodeName($(this).text());
	}).each(window.plugin.barcodeTranslator.updateBarcodeSpan);

	var mods = $('#portaldetails div.mods').find('span[title]');
	mods.each(window.plugin.barcodeTranslator.updateBarcodeModTitle);
};

window.plugin.barcodeTranslator.barcodeTrackerMarkerRE = /^[il1]+, \w+ ago$/i;
window.plugin.barcodeTranslator.barcodeGroupRE = /^([il1]+)/i;

window.plugin.barcodeTranslator.updatePlayerTracker = function() {
	var markers = $('.leaflet-marker-icon').each(function (i, j) {
		var t = $(this).attr('title');
		if (!t) {
			return;
		}
		if (!t.match(window.plugin.barcodeTranslator.barcodeTrackerMarkerRE)) {
			return;
		}
		var e = t.replace(
				window.plugin.barcodeTranslator.barcodeGroupRE,
				function(inp, bc) {
					var bc = bc.toLowerCase();
					if (window.plugin.barcodeTranslator.barcodes[bc]) {
						// console.log('barcode: we know', bc, 'as', window.plugin.barcodeTranslator.barcodes[bc]);
						var ac = '';
						if (inp.indexOf(',') != -1) {
							ac = inp.substr(inp.indexOf(','));
						}
						return window.plugin.barcodeTranslator.barcodes[bc] + ' (from barcode ' + inp + ')' + ac;
					} else {
						// console.log('barcode: this is a new barcode, fetching and re-calling');
						window.plugin.barcodeTranslator.seenAgentName(inp);
					}
					return inp;
				});
		if (e && e != t) {
			// console.log('barcode: replacing', t, 'with', e);
			$(this).attr('title', e);
		};
	});
};

window.plugin.barcodeTranslator.updateChatSpan = function(elem) {
	var t = $(this).text();
	if (!t) {
		return;
	}
	var given = window.plugin.barcodeTranslator.barcodes[t.toLowerCase()];
	if (given) {
		$(this).text(given).attr('title', 'from barcode ' + t);
	};
};

window.plugin.barcodeTranslator.updatePublicChat = function() {
	$('#chatall mark.nickname').each(
			window.plugin.barcodeTranslator.updateChatSpan);
};

window.plugin.barcodeTranslator.updateFactionChat = function() {
	$('#chatfaction mark.nickname').each(
			window.plugin.barcodeTranslator.updateChatSpan);
};

window.plugin.barcodeTranslator.updateAlerts = function() {
	$('#chatalerts mark.nickname').each(
			window.plugin.barcodeTranslator.updateChatSpan);
};

window.plugin.barcodeTranslator.onFactionChatDataAvailable = function(data) {
	// let the chat pane get updated, then swap the barcodes
	setTimeout(function() {
		console.log('barcodes: updating faction chat');
		window.plugin.barcodeTranslator.updateFactionChat();
	}, 1);
};

window.plugin.barcodeTranslator.barcodeRE = /^[il1]+$/i;

window.plugin.barcodeTranslator.isBarcodeName = function(name) {
	return name.match(window.plugin.barcodeTranslator.barcodeRE) !== null;
};

window.plugin.barcodeTranslator.seenAgentName = function(name) {
	if (!name) {
		return;
	}
	console.log('seen:', name);
	if (name.startsWith('@')) {
		name = name.substr(1);
	}
	name = name.toLowerCase();
	if (!window.plugin.barcodeTranslator.isBarcodeName(name)) {
		return;
	} else if (window.plugin.barcodeTranslator.barcodes[name]) {
		return;
	}
	if (!window.plugin.barcodeTranslator.awaitingLookup[name]) {
		window.plugin.barcodeTranslator.awaitingLookup[name] = true;
		if (!window.plugin.barcodeTranslator.lookupStartTimer) {
			window.plugin.barcodeTranslator.lookupStartTimer =
				setTimeout(window.plugin.barcodeTranslator.startPendingLookups, 0);
		}
	}
};

window.plugin.barcodeTranslator.onPortalDetailLoaded = function(data) {
  if(!data.success) return;

	var agents = {};
  var owner = data.details.owner;
	if (!owner) {
		owner = '';
	}
	agents[owner] = true;
  data.details.mods.forEach(function(mod) {
    if(mod && mod.owner) {
			agents[mod.owner] = true;
		}
  });

  var r = data.details.resonators;
  $.each(r, function(ind, reso) {
    if(!reso || !reso.owner) return true;
		agents[reso.owner] = true;
  });

	$.each(agents, function(name, unused) {
		window.plugin.barcodeTranslator.seenAgentName(name);
	});
};

// If the (translated) nickname is clicked and is actually a given name
// for a barcode, reverse-translate it for comm.  Replaces the standard
// nicknameClicked handler for that case, falls through for all others.
window.plugin.barcodeTranslator.onNicknameClicked = function(data) {
	console.log('barcode onNicknameClicked:', data);
	if (!data || !data.nickname) {
		return;
	}
	var r = true;
	$.each(window.plugin.barcodeTranslator.barcodes, function(bc, given) {
		if (data.nickname === given) {
			data.nickname = bc;
			// ctrl/cmd-click centers the map on the agent, if the player tracker
			// plugin knows them; let its handler run, with the barcode name
			var tracker = window.plugin.playerTracker;
			if (data.event && (data.event.ctrlKey || data.event.metaKey) &&
					tracker && tracker.findUser && tracker.findUser(bc)) {
				return false; // ends the loop, not the hook
			}
			window.chat.addNickname('@' + bc);
			r = false;
			return false
		}
	});
	return r;
};

window.plugin.barcodeTranslator.onPublicChatDataAvailable = function(data) {
	var agents = {};
	data.result.forEach(function(msg) {
    var plext = msg[2].plext;
		if (plext.plextType == 'SYSTEM_BROADCAST' &&
				plext.markup.length == 5) {
			if (plext.markup[0][0] == 'PLAYER' &&
					plext.markup[1][0] == 'TEXT') {
				agents[plext.markup[0][1].plain] = true;
			}
		}

    // search for "Your Lx Resonator on y was destroyed by z"
    if(plext.plextType == 'SYSTEM_NARROWCAST'
				&& plext.markup.length==6
			&& plext.markup[0][0] == 'TEXT'
			&& plext.markup[0][1].plain == 'Your '
			&& plext.markup[1][0] == 'TEXT'
			&& plext.markup[2][0] == 'TEXT'
			&& plext.markup[2][1].plain == ' Resonator on '
			&& plext.markup[3][0] == 'PORTAL'
			&& plext.markup[4][0] == 'TEXT'
			&& plext.markup[4][1].plain == ' was destroyed by '
			&& plext.markup[5][0] == 'PLAYER') {
			agents[plext.markup[5][1].plain] = true;
    }

    // search for "Your Portal x neutralized by y"
    // search for "Your Portal x is under attack by y"
    if(plext.plextType == 'SYSTEM_NARROWCAST'
    && plext.markup.length==4
    && plext.markup[0][0] == 'TEXT'
    && plext.markup[0][1].plain == 'Your Portal '
    && plext.markup[1][0] == 'PORTAL'
    && plext.markup[2][0] == 'TEXT'
    && (plext.markup[2][1].plain == ' neutralized by ' || plext.markup[2][1].plain == ' is under attack by ')
    && plext.markup[3][0] == 'PLAYER') {
			agents[plext.markup[3][1].plain] = true;
    }
  });

	$.each(agents, function(name, unused) {
		console.log('seen agent name', name, 'in public chat');
		window.plugin.barcodeTranslator.seenAgentName(name);
	});
	// let the chat table get built, then update
	setTimeout(function() {
		console.log('updating public chat');
		window.plugin.barcodeTranslator.updatePublicChat();
		window.plugin.barcodeTranslator.updateAlerts();
		// now that player tracker markers have (theoretically) been updated
		// go find them and update their titles
		setTimeout(window.plugin.barcodeTranslator.updatePlayerTracker, 1);
	}, 1);
};

var setup =  function() {
  window.plugin.barcodeTranslator.setupCallback();
}

// PLUGIN END //////////////////////////////////////////////////////////

setup.info = plugin_info; //add the script info data to the function as a property
if(!window.bootPlugins) window.bootPlugins = [];
window.bootPlugins.push(setup);
// if IITC has already booted, immediately run the 'setup' function
if(window.iitcLoaded && typeof setup === 'function') setup();
} // wrapper end
// inject code into site context
var script = document.createElement('script');
var info = {};
if (typeof GM_info !== 'undefined' && GM_info && GM_info.script) info.script = { version: GM_info.script.version, name: GM_info.script.name, description: GM_info.script.description };
script.appendChild(document.createTextNode('('+ wrapper +')('+JSON.stringify(info)+');'));
(document.body || document.head || document.documentElement).appendChild(script);

