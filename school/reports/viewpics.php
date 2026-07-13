<?php
	include_once("../connections/connection.php");
		
	$id = trim($_GET['id']);
	
	$query = "SELECT * from schoolinfo.studphoto 
				WHERE studid = '$id'"; 
	$result = mysql_query($query); 
	$data = mysql_fetch_array($result); 
	$n = $data['picture'];
	
	header("Content-type: image/jpeg"); 
	print $n; 

?>