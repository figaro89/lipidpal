#!/usr/bin/env python3
"""Builds src/catalog/data/foods.ts from the food composition tables. Never edit foods.ts by hand: change this file and run it again.

    python3 -I scripts/build-foods.py <cache dir> <USDA SR Legacy csv dir>

It also writes <cache dir>/names.tsv: our name next to the CREA and USDA names, to check by eye that every code points
at the food we mean.

- CREA (alimentinutrizione.it): total fat, fibre, the saturated share of fatty acids and the standard portion. Pages are
  fetched once and kept in <cache dir>.
- USDA SR Legacy (fdc.nal.usda.gov/download-datasets, "SR Legacy" csv, April 2018): used where CREA has no fatty-acid
  profile. We take CREA total fat times the USDA saturated share of the closest food (USDA below). Tofu is not in CREA
  at all and comes entirely from USDA.

To add a food: one row in FOODS (and in USDA when the script says CREA has no saturated fat for it), then the lists
below for what it is made of and what it contains. The colour is never written here: it comes from src/catalog/color.ts.
"""
import csv, html, os, re, subprocess, sys, time

# id, CREA code, name, family, guideline group, extra traits, portion grams (None = CREA standard portion), portion in words, better alternative
FOODS = [
('fiocchi_avena','003030',"Fiocchi d'avena",'cereali_integrali','prefer',{'ally':'oats_barley'},None,None,None),
('orzo','000095','Orzo perlato, cotto','cereali_integrali','prefer',{'ally':'oats_barley'},None,None,None),
('pane_integrale','000550','Pane integrale','cereali_integrali','prefer',{},None,None,None),
('pasta_integrale','000855','Pasta integrale, cotta','cereali_integrali','prefer',{},None,None,None),
('riso_integrale','000115','Riso integrale, cotto','cereali_integrali','prefer',{},None,None,None),
('pasta','000805','Pasta di semola, cotta','cereali_raffinati','moderate',{},None,None,'pasta_integrale'),
('pane_bianco','000530','Pane bianco','cereali_raffinati','moderate',{},None,None,'pane_integrale'),
('riso','000105','Riso bianco, cotto','cereali_raffinati','moderate',{},None,None,'riso_integrale'),
('fette_biscottate','001500','Fette biscottate','cereali_raffinati','moderate',{},None,None,None),
('lenticchie','004505','Lenticchie, cotte','legumi','prefer',{'ally':'legumes'},None,None,None),
('fagioli_borlotti','004125','Fagioli borlotti, cotti','legumi','prefer',{'ally':'legumes'},None,None,None),
('fagioli_cannellini','004210','Fagioli cannellini in scatola','legumi','prefer',{'ally':'legumes'},None,None,None),
('noci','008570','Noci','frutta_secca','prefer',{'ally':'nuts'},None,'una manciata (30 g)',None),
('mandorle','008540','Mandorle','frutta_secca','prefer',{'ally':'nuts'},None,'una manciata (30 g)',None),
('nocciole','008550','Nocciole','frutta_secca','prefer',{'ally':'nuts'},None,'una manciata (30 g)',None),
('olio_evo','009210',"Olio extravergine d'oliva",'oli','moderate',{'ally':'unsaturated_oil'},None,'un cucchiaio (10 g)',None),
('olio_girasole','009650','Olio di girasole','oli','moderate',{'ally':'unsaturated_oil'},None,'un cucchiaio (10 g)',None),
('maionese','502760','Maionese','salse','moderate',{},None,'un cucchiaio (10 g)',None),
('bevanda_soia','509010','Bevanda di soia','soia','prefer',{'ally':'soy'},None,'un bicchiere (125 ml)',None),
('salmone','122400','Salmone','pesce','prefer',{},None,None,None),
('sgombro','123000','Sgombro','pesce','prefer',{},None,None,None),
('merluzzo','121410','Merluzzo o nasello','pesce','prefer',{},None,None,None),
('tonno_olio','123610',"Tonno sott'olio, sgocciolato",'pesce','prefer',{},None,None,None),
('petto_pollo','106506','Petto di pollo, in padella','carne_bianca','prefer',{},None,None,None),
('uovo','181100','Uovo','uova','moderate',{},None,'1 uovo (50 g)',None),
('manzo_magro','101160','Manzo magro (fesa)','carne_rossa','moderate',{},None,None,None),
('manzo_costata','101150','Costata di manzo','carne_rossa','moderate',{},None,None,None),
('parmigiano','166000','Parmigiano Reggiano','latticini_interi','occasional',{},None,None,None),
('parmigiano_spolverata','166000','Parmigiano, una spolverata','latticini_interi','occasional',{},10,'una spolverata (10 g)',None),
('mozzarella','164820','Mozzarella','latticini_interi','occasional',{},None,None,None),
('ricotta','166820','Ricotta di vacca','latticini_interi','occasional',{},None,None,None),
('gorgonzola','162400','Gorgonzola','latticini_interi','occasional',{},None,None,None),
('yogurt_intero','150010','Yogurt intero','latticini_interi','occasional',{},None,'un vasetto (125 g)','yogurt_magro'),
('latte_intero','135010','Latte intero','latticini_interi','occasional',{},None,'un bicchiere (125 ml)','latte_scremato'),
('yogurt_magro','152000','Yogurt magro','latticini_magri','prefer',{},None,'un vasetto (125 g)',None),
('latte_scremato','135030','Latte scremato','latticini_magri','prefer',{},None,'un bicchiere (125 ml)',None),
('burro','190010','Burro','grassi_saturi','occasional',{},None,'una noce (10 g)','olio_evo'),
('panna','140400','Panna da cucina','grassi_saturi','occasional',{},None,None,None),
('salame','110640','Salame','salumi','occasional',{'processedMeat':True},None,None,None),
('prosciutto_crudo','110535','Prosciutto crudo','salumi','occasional',{'processedMeat':True},None,None,None),
('prosciutto_cotto','110400','Prosciutto cotto','salumi','occasional',{'processedMeat':True},None,None,None),
('mortadella','110200','Mortadella','salumi','occasional',{'processedMeat':True},None,None,None),
('wurstel','110906','Würstel','salumi','occasional',{'processedMeat':True},None,None,None),
('salsiccia','110716','Salsiccia, in padella','salumi','occasional',{'processedMeat':True},None,None,None),
('cornetto','002500','Cornetto','dolci','occasional',{},None,'1 cornetto (50 g)',None),
('biscotti_frollini','000900','Biscotti frollini','dolci','moderate',{},None,None,None),
('merendina','210060','Merendina tipo brioche','dolci','occasional',{},None,'1 merendina (30 g)',None),
('gelato','206040','Gelato fior di latte','dolci','occasional',{},None,None,None),
('cioccolato_fondente','203020','Cioccolato fondente','dolci','moderate',{},None,None,None),
('zucchero','201500','Zucchero','dolci','moderate',{},None,'un cucchiaino (5 g)',None),
('cola','401100','Bibita tipo cola','dolci','occasional',{},330,'una lattina (330 ml)',None),
('succo_frutta','008930','Succo di frutta','frutta','moderate',{},None,'un bicchiere (125 ml)',None),
('patate_bollite','006515','Patate bollite','patate','moderate',{},None,None,None),
('patate_fritte','006517','Patate fritte','fritti','moderate',{'fried':True},None,None,'patate_bollite'),
('patatine_busta','006570','Patatine in busta','fritti','moderate',{'fried':True},None,'un sacchetto piccolo (25 g)',None),
('mela','007120','Mela','frutta','prefer',{},None,'1 mela (150 g)',None),
('banana','007510','Banana','frutta','prefer',{},None,'1 banana (150 g)',None),
('arancia','008000','Arancia','frutta','prefer',{},None,'1 arancia (150 g)',None),
('pomodori','006600','Pomodori','verdura','prefer',{},None,None,None),
('spinaci','005705','Spinaci, cotti','verdura','prefer',{},None,None,None),
('broccoli','005105','Broccoli, cotti','verdura','prefer',{},None,None,None),
('zucchine','005735','Zucchine, cotte','verdura','prefer',{},None,None,None),
('lattuga','005410','Lattuga','verdura','prefer',{},None,None,None),
('carote','005150','Carote','verdura','prefer',{},None,None,None),
('vino_rosso','405020','Vino rosso','alcol','occasional',{'alcohol':True},None,'un bicchiere (125 ml)',None),
('birra','404010','Birra chiara','alcol','occasional',{'alcohol':True},330,'una lattina (330 ml)',None),
    ('ceci', '004005', 'Ceci, cotti', 'legumi', 'prefer', {'ally': 'legumes'}, 150, None, None),
    ('pizza_margherita', '000720', 'Pizza margherita, intera', 'pizza_focacce', 'occasional', {}, 300, 'una pizza (300 g)', None),
    ('pizza_trancio', '000720', 'Pizza margherita, un trancio', 'pizza_focacce', 'occasional', {}, 150, 'un trancio (150 g)', None),
    # Vegetables
    ('asparagi', '005045', 'Asparagi, cotti', 'verdura', 'prefer', {}, None, None, None),
    ('bieta', '005085', 'Bieta, cotta', 'verdura', 'prefer', {}, None, None, None),
    ('carciofi', '005125', 'Carciofi, cotti', 'verdura', 'prefer', {}, None, None, None),
    ('cavolfiore', '005165', 'Cavolfiore, cotto', 'verdura', 'prefer', {}, None, None, None),
    ('cavolini_bruxelles', '005175', 'Cavolini di Bruxelles, cotti', 'verdura', 'prefer', {}, None, None, None),
    ('cavolo_cappuccio', '005200', 'Cavolo cappuccio, crudo', 'verdura', 'prefer', {}, None, None, None),
    ('verza', '005215', 'Verza, cotta', 'verdura', 'prefer', {}, None, None, None),
    ('cetrioli', '005220', 'Cetrioli', 'verdura', 'prefer', {}, None, None, None),
    ('cicoria', '005245', 'Cicoria, cotta', 'verdura', 'prefer', {}, None, None, None),
    ('cipolle', '005300', 'Cipolle', 'verdura', 'prefer', {}, None, None, None),
    ('finocchi', '005320', 'Finocchi, crudi', 'verdura', 'prefer', {}, None, None, None),
    ('funghi', '006006', 'Funghi champignon, in padella', 'verdura', 'prefer', {}, None, None, None),
    ('melanzane', '005506', 'Melanzane, in padella', 'verdura', 'prefer', {}, None, None, None),
    ('peperoni', '005600', 'Peperoni, crudi', 'verdura', 'prefer', {}, None, None, None),
    ('porri', '005655', 'Porri, cotti', 'verdura', 'prefer', {}, None, None, None),
    ('radicchio', '005440', 'Radicchio rosso', 'verdura', 'prefer', {}, None, None, None),
    ('rucola', '005460', 'Rucola', 'verdura', 'prefer', {}, None, None, None),
    ('scarola', '005465', 'Scarola', 'verdura', 'prefer', {}, None, None, None),
    ('sedano', '005680', 'Sedano', 'verdura', 'prefer', {}, None, None, None),
    ('zucca', '005720', 'Zucca', 'verdura', 'prefer', {}, None, None, None),
    ('pomodorini', '006650', 'Pomodorini', 'verdura', 'prefer', {}, None, None, None),
    ('barbabietole', '005065', 'Barbabietole rosse, cotte', 'verdura', 'prefer', {}, None, None, None),
    ('cime_di_rapa', '005095', 'Cime di rapa, cotte', 'verdura', 'prefer', {}, None, None, None),
    ('minestrone', '905010', 'Minestrone di verdure', 'verdura', 'prefer', {}, None, None, None),
    ('mais_dolce', '000070', 'Mais dolce in scatola', 'verdura', 'prefer', {}, None, None, None),
    ('olive', '008800', 'Olive da tavola', 'verdura', 'moderate', {}, None, None, None),
    # Legumes
    ('piselli', '004706', 'Piselli freschi, in padella', 'legumi', 'prefer', {}, None, None, None),
    ('piselli_scatola', '004720', 'Piselli in scatola', 'legumi', 'prefer', {}, None, None, None),
    ('fave', '004425', 'Fave secche, cotte', 'legumi', 'prefer', {'ally': 'legumes'}, None, None, None),
    ('lupini', '004600', 'Lupini', 'legumi', 'prefer', {'ally': 'legumes'}, None, None, None),
    # Fruit
    ('albicocche', '007000', 'Albicocche', 'frutta', 'prefer', {}, None, None, None),
    ('ananas', '007460', 'Ananas', 'frutta', 'prefer', {}, None, None, None),
    ('ciliegie', '007710', 'Ciliegie', 'frutta', 'prefer', {}, None, None, None),
    ('clementine', '008020', 'Clementine', 'frutta', 'prefer', {}, None, None, None),
    ('anguria', '007040', 'Anguria', 'frutta', 'prefer', {}, None, None, None),
    ('fichi', '007050', 'Fichi', 'frutta', 'prefer', {}, None, None, None),
    ('fragole', '007730', 'Fragole', 'frutta', 'prefer', {}, None, None, None),
    ('kiwi', '007570', 'Kiwi', 'frutta', 'prefer', {}, None, None, None),
    ('lamponi', '007740', 'Lamponi', 'frutta', 'prefer', {}, None, None, None),
    ('kaki', '007090', 'Kaki', 'frutta', 'prefer', {}, None, None, None),
    ('mandarini', '008060', 'Mandarini', 'frutta', 'prefer', {}, None, None, None),
    ('melagrana', '007100', 'Melagrana', 'frutta', 'prefer', {}, None, None, None),
    ('melone', '007230', 'Melone', 'frutta', 'prefer', {}, None, None, None),
    ('mirtilli', '007760', 'Mirtilli', 'frutta', 'prefer', {}, None, None, None),
    ('pesche', '007290', 'Pesche', 'frutta', 'prefer', {}, None, None, None),
    ('pompelmo', '008070', 'Pompelmo', 'frutta', 'prefer', {}, None, None, None),
    ('prugne', '007340', 'Prugne', 'frutta', 'prefer', {}, None, None, None),
    ('uva', '007380', 'Uva', 'frutta', 'prefer', {}, None, None, None),
    ('pere', '007260', 'Pere', 'frutta', 'prefer', {}, None, None, None),
    ('avocado', '007490', 'Avocado', 'frutta', 'prefer', {}, None, None, None),
    ('albicocche_secche', '007030', 'Albicocche secche', 'frutta', 'moderate', {}, None, None, None),
    ('datteri', '007630', 'Datteri', 'frutta', 'moderate', {}, None, None, None),
    ('fichi_secchi', '007070', 'Fichi secchi', 'frutta', 'moderate', {}, None, None, None),
    ('prugne_secche', '007370', 'Prugne secche', 'frutta', 'moderate', {}, None, None, None),
    ('uvetta', '007410', 'Uvetta', 'frutta', 'moderate', {}, None, None, None),
    ('frutta_sciroppata', '008940', 'Frutta sciroppata', 'frutta', 'moderate', {}, None, None, None),
    # Nuts and seeds
    ('anacardi', '008610', 'Anacardi', 'frutta_secca', 'prefer', {'ally': 'nuts', 'contains': ['nuts']}, None, 'una manciata (30 g)', None),
    ('pinoli', '008590', 'Pinoli', 'frutta_secca', 'prefer', {'ally': 'nuts', 'contains': ['nuts']}, None, None, None),
    ('pistacchi', '008600', 'Pistacchi', 'frutta_secca', 'prefer', {'ally': 'nuts', 'contains': ['nuts']}, None, 'una manciata (30 g)', None),
    ('arachidi', '008500', 'Arachidi tostate', 'frutta_secca', 'prefer', {'contains': ['nuts']}, None, 'una manciata (30 g)', None),
    ('cocco', '007520', 'Cocco fresco', 'frutta', 'moderate', {}, None, None, None),
    # Cereals
    ('farro', '000025', 'Farro perlato, cotto', 'cereali_raffinati', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('couscous', '000046', 'Couscous, cotto', 'cereali_raffinati', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('polenta', '000076', 'Polenta', 'cereali_raffinati', 'moderate', {}, None, None, None),
    ('quinoa', '000097', 'Quinoa, cotta', 'cereali_integrali', 'prefer', {}, None, None, None),
    ('corn_flakes', '003020', 'Corn flakes', 'cereali_raffinati', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('muesli', '003040', 'Muesli', 'cereali_raffinati', 'moderate', {'contains': ['gluten', 'nuts']}, None, None, None),
    ('grissini', '002000', 'Grissini', 'cereali_raffinati', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('crackers', '001020', 'Crackers salati', 'cereali_raffinati', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('crackers_integrali', '001030', 'Crackers integrali', 'cereali_integrali', 'prefer', {'contains': ['gluten']}, None, None, None),
    ('fette_biscottate_integrali', '001510', 'Fette biscottate integrali', 'cereali_integrali', 'prefer', {'contains': ['gluten']}, None, None, None),
    ('panini_latte', '000580', 'Panini al latte', 'cereali_raffinati', 'moderate', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk']}, None, None, None),
    ('pasta_uovo', '000871', "Pasta all'uovo, cotta", 'cereali_raffinati', 'moderate', {'origin': 'dairy_egg', 'contains': ['gluten', 'egg']}, None, None, None),
    ('ravioli', '000876', 'Ravioli, cotti', 'cereali_raffinati', 'moderate', {'origin': 'meat', 'contains': ['gluten', 'egg', 'milk']}, None, None, None),
    ('tortellini', '000885', 'Tortellini, cotti', 'cereali_raffinati', 'moderate', {'origin': 'meat', 'contains': ['gluten', 'egg', 'milk', 'pork']}, None, None, None),
    ('gnocchi', '006591', 'Gnocchi di patate, cotti', 'patate', 'moderate', {'contains': ['gluten']}, None, None, None),
    ('pizza_bianca', '000700', 'Pizza bianca', 'pizza_focacce', 'moderate', {'origin': 'plant', 'contains': ['gluten']}, None, None, None),
    ('pizza_rossa', '000710', 'Pizza rossa, senza mozzarella', 'pizza_focacce', 'moderate', {'origin': 'plant', 'contains': ['gluten']}, 150, 'un trancio (150 g)', None),
    # Fish and seafood
    ('alici', '120010', 'Alici', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('alici_olio', '120020', "Alici sott'olio", 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('dentice', '120910', 'Dentice', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('orata', '121720', 'Orata', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('sardine', '122800', 'Sardine', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('sardine_fritte', '122806', 'Sardine fritte', 'fritti', 'prefer', {'fried': True, 'origin': 'fish', 'contains': ['fish', 'gluten']}, None, None, 'sardine'),
    ('sogliola', '123100', 'Sogliola', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('spigola', '123200', 'Spigola', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('trota', '124000', 'Trota', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('tonno_fresco', '123500', 'Tonno fresco', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('tonno_naturale', '123550', 'Tonno al naturale', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('salmone_affumicato', '122410', 'Salmone affumicato', 'pesce', 'prefer', {'contains': ['fish']}, None, None, None),
    ('bastoncini_pesce', '121490', 'Bastoncini di pesce', 'fritti', 'moderate', {'fried': True, 'origin': 'fish', 'contains': ['fish', 'gluten']}, None, None, 'merluzzo'),
    ('calamari', '127100', 'Calamari', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    ('cozze', '127120', 'Cozze', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    ('gamberi', '128100', 'Gamberi', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    ('polpo', '127150', 'Polpo', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    ('seppie', '127160', 'Seppie', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    ('vongole', '127170', 'Vongole', 'molluschi_crostacei', 'moderate', {'contains': ['fish']}, None, None, None),
    # Meat
    ('tacchino', '106856', 'Fesa di tacchino, al forno', 'carne_bianca', 'prefer', {}, None, None, None),
    ('pollo_coscia', '106613', 'Sovracoscia di pollo senza pelle, al forno', 'carne_bianca', 'prefer', {}, None, None, None),
    ('pollo_con_pelle', '106251', 'Pollo arrosto con la pelle', 'carne_bianca', 'moderate', {}, None, None, 'petto_pollo'),
    ('coniglio', '107019', 'Coniglio, cotto', 'carne_bianca', 'prefer', {}, None, None, None),
    ('vitello', '101521', 'Filetto di vitello, in padella', 'carne_rossa', 'moderate', {}, None, None, None),
    ('maiale_bistecca', '105236', 'Bistecca di maiale, in padella', 'carne_rossa', 'moderate', {'contains': ['pork']}, None, None, None),
    ('agnello', '104029', 'Agnello, al forno', 'carne_rossa', 'moderate', {}, None, None, None),
    ('agnello_costolette', '104043', 'Costolette di agnello, al forno', 'carne_rossa', 'moderate', {}, None, None, None),
    # CREA's portion is a 30 g fast-food patty: a butcher's hamburger is about 100 g.
    ('hamburger_carne', '119050', 'Hamburger di manzo, solo carne', 'carne_rossa', 'moderate', {}, 100, '1 hamburger (100 g)', None),
    ('bresaola', '110020', 'Bresaola', 'salumi', 'occasional', {'processedMeat': True}, None, None, None),
    ('speck', '110800', 'Speck', 'salumi', 'occasional', {'processedMeat': True, 'contains': ['pork']}, None, None, None),
    ('pancetta', '110310', 'Pancetta', 'salumi', 'occasional', {'processedMeat': True, 'contains': ['pork']}, None, None, None),
    ('coppa', '110150', 'Coppa', 'salumi', 'occasional', {'processedMeat': True, 'contains': ['pork']}, None, None, None),
    ('cotechino', '110190', 'Cotechino', 'salumi', 'occasional', {'processedMeat': True, 'contains': ['pork']}, None, None, None),
    # Fast food
    ('hamburger_panino', '119030', 'Hamburger nel panino, fast food', 'fast_food', 'occasional', {'origin': 'meat', 'contains': ['gluten']}, None, None, None),
    ('cheeseburger', '119020', 'Cheeseburger, fast food', 'fast_food', 'occasional', {'origin': 'meat', 'contains': ['gluten', 'milk']}, None, None, None),
    ('nuggets', '119040', 'Crocchette di pollo, fast food', 'fast_food', 'occasional', {'fried': True, 'origin': 'meat', 'contains': ['gluten']}, None, None, 'petto_pollo'),
    ('patatine_fast_food', '119080', 'Patatine fritte, fast food', 'fritti', 'moderate', {'fried': True}, None, None, 'patate_bollite'),
    # Dairy and eggs
    ('brie', '160410', 'Brie', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('caciocavallo', '160800', 'Caciocavallo', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('crescenza', '160890', 'Crescenza', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('emmental', '161610', 'Emmental', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('feta', '162000', 'Feta', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('fontina', '162020', 'Fontina', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('formaggino', '162030', 'Formaggino', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('formaggio_spalmabile', '162050', 'Formaggio spalmabile', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, 'formaggio_spalmabile_light'),
    ('formaggio_spalmabile_light', '170510', 'Formaggio spalmabile light', 'latticini_magri', 'moderate', {'contains': ['milk']}, None, None, None),
    ('fiocchi_latte', '170010', 'Fiocchi di latte magri', 'latticini_magri', 'moderate', {'contains': ['milk']}, None, None, None),
    ('grana', '162410', 'Grana Padano', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('mascarpone', '164800', 'Mascarpone', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('provolone', '166100', 'Provolone', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('robiola', '166850', 'Robiola', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('scamorza', '167200', 'Scamorza', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('stracchino', '167250', 'Stracchino', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('taleggio', '167600', 'Taleggio', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('pecorino', '166050', 'Pecorino', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('mozzarella_bufala', '164810', 'Mozzarella di bufala', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('yogurt_greco_magro', '150030', 'Yogurt greco 0%', 'latticini_magri', 'prefer', {'contains': ['milk']}, None, 'un vasetto (125 g)', None),
    ('yogurt_greco_intero', '150020', 'Yogurt greco intero', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, 'un vasetto (125 g)', 'yogurt_greco_magro'),
    ('yogurt_frutta', '150500', 'Yogurt intero alla frutta', 'latticini_interi', 'occasional', {'contains': ['milk']}, None, 'un vasetto (125 g)', 'yogurt_magro'),
    ('yogurt_parz_scremato', '151000', 'Yogurt parzialmente scremato', 'latticini_magri', 'moderate', {'contains': ['milk']}, None, 'un vasetto (125 g)', None),
    ('latte_parz_scremato', '135020', 'Latte parzialmente scremato', 'latticini_magri', 'moderate', {'contains': ['milk']}, None, 'un bicchiere (125 ml)', None),
    ('panna_montata', '140300', 'Panna da montare', 'grassi_saturi', 'occasional', {'contains': ['milk']}, None, None, None),
    ('frittata', '181117', 'Uova strapazzate o frittata', 'uova', 'moderate', {'contains': ['egg']}, None, None, None),
    # Fats and sauces
    ('olio_oliva', '009200', "Olio d'oliva", 'oli', 'moderate', {'ally': 'unsaturated_oil'}, None, 'un cucchiaio (10 g)', None),
    ('olio_mais', '009660', 'Olio di mais', 'oli', 'moderate', {'ally': 'unsaturated_oil'}, None, 'un cucchiaio (10 g)', None),
    ('olio_arachide', '009610', 'Olio di arachide', 'oli', 'moderate', {'ally': 'unsaturated_oil', 'contains': ['nuts']}, None, 'un cucchiaio (10 g)', None),
    ('olio_cocco', '009620', 'Olio di cocco', 'grassi_saturi', 'occasional', {'origin': 'plant'}, None, 'un cucchiaio (10 g)', 'olio_evo'),
    ('olio_palma', '009680', 'Olio di palma', 'grassi_saturi', 'occasional', {'origin': 'plant'}, None, 'un cucchiaio (10 g)', 'olio_evo'),
    ('strutto', '193010', 'Strutto', 'grassi_saturi', 'occasional', {'origin': 'meat', 'contains': ['pork']}, None, 'un cucchiaio (10 g)', 'olio_evo'),
    ('lardo', '191010', 'Lardo', 'grassi_saturi', 'occasional', {'origin': 'meat', 'contains': ['pork']}, None, None, None),
    ('ketchup', '502260', 'Ketchup', 'salse', 'moderate', {}, None, None, None),
    # Sweets and drinks
    ('cioccolato_latte', '203010', 'Cioccolato al latte', 'dolci', 'moderate', {'origin': 'dairy_egg', 'contains': ['milk', 'soy']}, None, None, None),
    ('panettone', '216000', 'Panettone', 'dolci', 'occasional', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk', 'egg']}, None, None, None),
    ('torta_margherita', '209010', 'Torta margherita', 'dolci', 'occasional', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk', 'egg']}, None, None, None),
    ('wafer_cioccolato', '214500', 'Wafer ricoperto di cioccolato', 'dolci', 'occasional', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk', 'soy']}, None, None, None),
    ('merendina_marmellata', '210030', 'Merendina con marmellata', 'dolci', 'occasional', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk', 'egg']}, None, None, None),
    ('savoiardi', '215000', 'Savoiardi', 'dolci', 'moderate', {'origin': 'dairy_egg', 'contains': ['gluten', 'egg']}, None, None, None),
    ('biscotti_secchi', '000950', 'Biscotti secchi', 'dolci', 'moderate', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk']}, None, None, None),
    ('biscotti_integrali', '000910', 'Biscotti integrali', 'dolci', 'moderate', {'origin': 'dairy_egg', 'contains': ['gluten', 'milk']}, None, None, None),
    ('sorbetto_limone', '206800', 'Sorbetto al limone', 'dolci', 'moderate', {}, None, None, None),
    ('ghiacciolo', '206710', 'Ghiacciolo', 'dolci', 'moderate', {}, None, None, None),
    ('marmellata', '204500', 'Marmellata', 'dolci', 'moderate', {}, None, None, None),
    # Honey comes from bees: fine for vegetarians, not for vegans, like dairy and eggs.
    ('miele', '210010', 'Miele', 'dolci', 'moderate', {'origin': 'dairy_egg'}, None, None, None),
    ('aranciata', '401010', 'Aranciata', 'dolci', 'occasional', {}, 330, 'una lattina (330 ml)', None),
    ('vino_bianco', '405010', 'Vino bianco', 'alcol', 'occasional', {'alcohol': True}, None, 'un bicchiere (125 ml)', None),
]

# Closest USDA SR Legacy food (fdc id) for the saturated share of fat, where CREA has none.
USDA = {
    'fiocchi_avena': 173904, 'orzo': 170285, 'pane_integrale': 172688, 'pasta_integrale': 168910, 'riso_integrale': 168875, 'pasta': 168928,
    'pane_bianco': 174913, 'riso': 168930, 'fette_biscottate': 171372, 'lenticchie': 172421, 'fagioli_borlotti': 173736, 'fagioli_cannellini': 175204,
    'ceci': 173757, 'bevanda_soia': 172446, 'yogurt_magro': 170887, 'mela': 171688, 'banana': 173944, 'arancia': 169097, 'pomodori': 170457,
    'spinaci': 168463, 'broccoli': 169967, 'zucchine': 169292, 'lattuga': 169249, 'carote': 170393, 'patate_bollite': 170440,
    'biscotti_frollini': 174967, 'cola': 174852, 'succo_frutta': 173933, 'tonno_olio': 173708, 'mozzarella': 170845, 'salsiccia': 174586,
    'cornetto': 174987, 'gelato': 167575, 'patate_fritte': 170118, 'patatine_busta': 169677, 'pizza_margherita': 170317, 'pizza_trancio': 170317,
    # Added with the full catalogue: the closest USDA food found by name. Italian cheeses use the nearest cheese of the same kind.
    'asparagi': 168390, 'bieta': 170401, 'carciofi': 168386, 'cavolfiore': 170397, 'cavolini_bruxelles': 169971, 'cavolo_cappuccio': 169975, 'verza': 170389, 'cetrioli': 168409, 'cicoria': 169992, 'cipolle': 170000, 'funghi': 169253, 'melanzane': 169229, 'peperoni': 170108, 'porri': 168426, 'radicchio': 168564, 'rucola': 169387, 'scarola': 168412, 'sedano': 169988, 'zucca': 168448, 'pomodorini': 170457, 'cime_di_rapa': 170382, 'minestrone': 172913, 'mais_dolce': 169214, 'olive': 169094, 'piselli': 170420, 'piselli_scatola': 170013, 'fave': 173753, 'lupini': 172424, 'albicocche': 171697, 'ciliegie': 171719, 'fichi': 173021, 'fragole': 167762, 'kiwi': 168153, 'lamponi': 167755, 'kaki': 169941, 'mandarini': 169105, 'melagrana': 169134, 'melone': 169092, 'mirtilli': 171711, 'prugne': 169949, 'uva': 174683, 'pere': 169118, 'albicocche_secche': 173941, 'datteri': 171726, 'fichi_secchi': 174665, 'prugne_secche': 168162, 'pinoli': 170591, 'couscous': 169700, 'polenta': 169697, 'crackers': 172746, 'crackers_integrali': 172749, 'fette_biscottate_integrali': 171372, 'panini_latte': 172793, 'ravioli': 173328, 'tortellini': 172094, 'gnocchi': 170493, 'pizza_bianca': 167945, 'pizza_rossa': 167945, 'alici_olio': 174183, 'dentice': 173698, 'tonno_naturale': 173709, 'bastoncini_pesce': 174195, 'gamberi': 174210, 'seppie': 174215, 'pollo_coscia': 172388, 'pollo_con_pelle': 171450, 'coniglio': 172522, 'maiale_bistecca': 167820, 'cotechino': 174586, 'hamburger_panino': 170694, 'brie': 172177, 'caciocavallo': 170850, 'crescenza': 173418, 'emmental': 171251, 'feta': 173420, 'formaggino': 170853, 'formaggio_spalmabile': 173418, 'formaggio_spalmabile_light': 169079, 'fiocchi_latte': 172182, 'mascarpone': 173418, 'robiola': 173418, 'scamorza': 170845, 'stracchino': 173418, 'taleggio': 172177, 'pecorino': 171249, 'mozzarella_bufala': 170845, 'yogurt_greco_intero': 171304, 'panna_montata': 170859, 'frittata': 172187, 'torta_margherita': 172706, 'wafer_cioccolato': 167992, 'merendina_marmellata': 172706, 'savoiardi': 174959, 'biscotti_secchi': 168014, 'clementine': 169105, 'uvetta': 168165, 'farro': 169745, 'corn_flakes': 174648, 'grissini': 174929, 'pasta_uovo': 168926, 'agnello': 172485, 'agnello_costolette': 172485, 'cheeseburger': 170691, 'biscotti_integrali': 174957, 'panettone': 174987,
}
# Not in CREA: id, USDA fdc id, name, family, group, extra traits, portion grams, portion in words.
USDA_ONLY = [('tofu', 172476, 'Tofu', 'soia', 'prefer', {'ally': 'soy'}, 100, None)]

ORIGIN_BY_FAMILY = {'molluschi_crostacei': 'fish', 'carne_bianca': 'meat', 'carne_rossa': 'meat', 'salumi': 'meat', 'pesce': 'fish', 'latticini_interi': 'dairy_egg', 'latticini_magri': 'dairy_egg', 'uova': 'dairy_egg', 'grassi_saturi': 'dairy_egg', 'pizza_focacce': 'dairy_egg'}
DAIRY_EGG = 'maionese cornetto biscotti_frollini merendina gelato cioccolato_fondente'.split()
# From the usual recipe. Packaged foods vary: the app must always tell the customer to read the label.
CONTAINS = {
    'gluten': 'fiocchi_avena orzo pane_integrale pasta_integrale pasta pane_bianco fette_biscottate cornetto biscotti_frollini merendina birra pizza_margherita pizza_trancio',
    'milk': 'parmigiano parmigiano_spolverata mozzarella ricotta gorgonzola yogurt_intero latte_intero yogurt_magro latte_scremato burro panna cornetto biscotti_frollini merendina gelato cioccolato_fondente pizza_margherita pizza_trancio',
    'egg': 'uovo maionese cornetto biscotti_frollini merendina gelato',
    'nuts': 'noci mandorle nocciole mortadella',
    'fish': 'salmone sgombro merluzzo tonno_olio',
    'soy': 'bevanda_soia cioccolato_fondente merendina tofu',
    'pork': 'salame prosciutto_crudo prosciutto_cotto mortadella wurstel salsiccia',
}


def num(x):
    return 0.0 if x in (None, 'tr', '') else float(x.replace(',', '.'))


def crea(code, cache):
    path = os.path.join(cache, f'p{code}.html')
    if not os.path.exists(path):
        subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', '-o', path, f'https://www.alimentinutrizione.it/tabelle-nutrizionali/{code}'], check=True)
        time.sleep(0.4)
    page = open(path, encoding='utf-8', errors='replace').read()
    text = re.sub(r'<script.*?</script>|<style.*?</style>', '', page, flags=re.S)
    rows = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</tr>', '\n', re.sub(r'</t[dh]>', '\t', text))))
    lines = [re.sub(r'[ \xa0]+', ' ', line).strip() for line in rows.split('\n')]

    def value(prefix):
        for line in lines:
            if line.lower().startswith(prefix.lower()):
                cells = [c.strip() for c in line.split('\t')]
                return cells[2] if len(cells) > 2 else None

    share = re.search(r'Acidi grassi Saturi \(%\)\s*%\s*([\d.,]+)', html.unescape(re.sub(r'<[^>]+>', '\t', page)))
    portion = re.search(r'Valore per Porzione\s*([\d.,]+)\s*(g|ml)', rows)
    title = re.search(r'<title>AlimentiNUTrizione - ([^<]*)</title>', page)
    assert value('Lipidi (g)') is not None and portion and title, f'CREA page {code} not understood'
    return {'name': html.unescape(title.group(1)).strip(), 'fat': num(value('Lipidi (g)')), 'fib': num(value('Fibra totale')), 'no_fib': value('Fibra totale') is None, 'sat_share': float(share.group(1)) / 100 if share else None, 'portion': float(portion.group(1))}


def usda(ids, folder):
    want = {'1004': 'fat', '1258': 'sat', '1079': 'fib'}
    out = {int(r['fdc_id']): {'name': r['description']} for r in csv.DictReader(open(os.path.join(folder, 'food.csv'), newline='')) if int(r['fdc_id']) in ids}
    for row in csv.DictReader(open(os.path.join(folder, 'food_nutrient.csv'), newline='')):
        if int(row['fdc_id']) in ids and row['nutrient_id'] in want:
            out.setdefault(int(row['fdc_id']), {})[want[row['nutrient_id']]] = float(row['amount'])
    return out


def quote(s):
    return "'" + s.replace("'", "\\'") + "'"


def row(fid, name, family, group, extra, grams, words, better, sat, fib, source):
    extra = dict(extra)
    origin = extra.pop('origin', None) or ('dairy_egg' if fid in DAIRY_EGG else ORIGIN_BY_FAMILY.get(family, 'plant'))
    contains = extra.pop('contains', None) or [k for k, v in CONTAINS.items() if fid in v.split()]
    parts = [f'id: {quote(fid)}', f'name: {{ it: {quote(name)} }}', f'family: {quote(family)}', f'portion: {{ it: {quote(words or f"{grams:g} g")} }}', f'portionG: {grams:g}', f'group: {quote(group)}', f'satFatPer100: {round(sat, 1):g}', f'fiberPer100: {round(fib, 1):g}']
    parts += [f'{k}: {quote(v) if isinstance(v, str) else "true"}' for k, v in extra.items()]
    parts += [f'origin: {quote(origin)}', 'contains: [' + ', '.join(quote(c) for c in contains) + ']'] + source
    if better:
        parts.append(f'better: {quote(better)}')
    return '  { ' + ', '.join(parts) + ' },'


def main(cache, usda_folder):
    table = usda(set(USDA.values()) | {u[1] for u in USDA_ONLY}, usda_folder)
    out = ["import type { Food } from '../types';", '', '// Generated by scripts/build-foods.py from the CREA and USDA food composition tables. Do not edit by hand.', "// dataFrom 'CREA': every number is CREA's. 'CREA+USDA': CREA total fat times the saturated share of the USDA food in usdaFdcId.", "// 'USDA': the food is not in CREA.", 'export const FOODS: Food[] = [']
    missing, names, no_fibre = [], [], []
    for fid, code, name, family, group, extra, grams, words, better in FOODS:
        c = crea(code, cache)
        names.append((fid, name, c['name'], table.get(USDA[fid], {}).get('name', '?') if fid in USDA and c['sat_share'] is None and c['fat'] else ''))
        if c['no_fib']:
            no_fibre.append(fid)
        source = ["dataFrom: 'CREA'", f'creaCode: {quote(code)}']
        if c['sat_share'] is not None:
            sat = c['fat'] * c['sat_share']
        elif c['fat'] == 0:
            sat = 0.0
        else:
            u = table.get(USDA.get(fid), {})
            if not u.get('fat') or 'sat' not in u:
                missing.append(f'{fid} ({name}, fat {c["fat"]}/100 g)')
                continue
            sat = c['fat'] * u['sat'] / u['fat']
            source = ["dataFrom: 'CREA+USDA'", f'creaCode: {quote(code)}', f'usdaFdcId: {USDA[fid]}']
        out.append(row(fid, name, family, group, extra, grams or c['portion'], words, better, sat, c['fib'], source))
    assert not missing, 'CREA has no saturated fat for these, add the closest USDA food (one with fat and saturated fat) to USDA:\n  ' + '\n  '.join(missing)
    for fid, fdc, name, family, group, extra, grams, words in USDA_ONLY:
        assert fdc in table and 'sat' in table[fdc], f'{fid}: USDA food {fdc} not found or without saturated fat'
        u = table[fdc]
        out.append(row(fid, name, family, group, extra, grams, words, None, u['sat'], u.get('fib', 0.0), ["dataFrom: 'USDA'", f'usdaFdcId: {fdc}']))
    out += ['];', '']
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'catalog', 'data', 'foods.ts'), 'w').write('\n'.join(out))
    open(os.path.join(cache, 'names.tsv'), 'w').write(''.join('\t'.join(n) + '\n' for n in names))
    print(len(FOODS) + len(USDA_ONLY), 'foods')
    if no_fibre:
        print('CREA gives no fibre for these, written as 0:', ' '.join(no_fibre))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
