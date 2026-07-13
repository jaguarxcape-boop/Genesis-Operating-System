<?php
session_start();
include_once("../connections/connection.php");
$usid = $_SESSION['userid'];
  	 $name = $_SESSION['username'] ;
	
	
	echo " You are welcome home";


?>