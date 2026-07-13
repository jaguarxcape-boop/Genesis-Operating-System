<?php
	include_once("../connections/connection.php");
		
	$id = trim($_GET['id']);
	
	$query = "SELECT * from schoolassess.signatureac 
				WHERE hid = '$id'"; 
	$result = mysql_query($query); 
	$data = mysql_fetch_array($result); 
	$n = $data['signature'];
	
	header("Content-type: image/jpeg"); 
	print $n; 

?>