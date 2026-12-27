# Expense

You can see (and use) a running installation at
http://kulutus.seuranta.org/

## Installation

### Files

#### Method #1: virtual server
The suggested installation method is to install everything into a virtual
server folder (e.g. /www/expense).

	cd /www
	git clone https://github.com/samuelmr/expense.git

Then you could add to your Apache configuration something like:

	<VirtualHost *:80>
	 ServerAdmin me@example.com
 	 ServerName expense.example.com
	 DocumentRoot /www/expense/htdocs
	 # ... other settings
	</VirtualHost>

And into your php.ini:

	 include_path = ".:../include"

#### Method #2: home directory and symlinks
You can keep the code where you like, e.g.

	cd # go to home directory
	git clone https://github.com/samuelmr/expense.git # get files
	cd /var/www/htocs # go to your www directory to create symlinks
	ln -s /home/`whoami`/expense/htdocs expense
	ln -s /home/`whoami`/expense/include expense/include

### Create database tables
You should create a new database for Expense. There will be more tables
created dynamically, later.

	mysql -u username -p database < sql/user_auth.sql
	mysql -u username -p database < sql/expense2_demo.sql
	mysql -u username -p database < sql/expense2_config.sql

### Create configuration file and set your database credentials

	cp include/db_config-sample.php include/db_config.php
	$EDITOR include/db_config.php

### Create reference data (averages and minimum budgets)

	php scripts/create-references.php

You can log on to your own installation with username `demo` and password `demo`. You should also be able to create a new user account and insert your own data.

### Create cron jobs
If you want to keep the reference data up to date or reset the demo account
every now and then, add these to your crontab (update all paths to reflect
your environment):

	# reset the demo user's data with lorem ipsum every night
	30 3 * * * /usr/bin/php /www/expense/scripts/reset-demo.php
	
	# stat.fi updates price index information 15th of every month,
	# update reference tables sometime in the morning
	45 10 15 * * /usr/bin/php /www/expense/scripts/create-references.php

### Receipt processor (optional)
`process/` has a Node.js app that reads receipts from a Google Drive folder and
inserts them into the database. Its personal preferences are in `settings.json`:

	cd process
	cp settings-sample.json settings.json
	$EDITOR settings.json

* `tag` is added to the beginning of every product
* `fuelDescriptions` replaces the product name on fuel receipts, separately for
  `petrol` and `diesel`. Leave one out to keep the name on the receipt.

### That's it
