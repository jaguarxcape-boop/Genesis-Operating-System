<?php
include_once("../connections/connection.php");
	
	//get form varaibles
	$studid = $_POST['studid'];
	$csession = $_POST['session'];
	
	$house = $_POST['house'];

	
	$year = substr($csession,0,4);
	$term = substr($csession,4,1); 
	/// get level id
	
	$qu_level = mysql_query("SELECT cid, class, levelid from schoolinfo.class WHERE cid = '$prom_class'");
	$rw_level = mysql_fetch_array($qu_level);
	
	$level = $rw_level['levelid'];
	
	$query_check = mysql_query("SELECT * from schoolassess.teacher_remarks
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
	
	if(mysql_num_rows($query_check)==1)
	{
	$query_update = mysql_query("UPDATE schoolassess.teacher_remarks
							set housemaster = '$house'
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
							
	/*$query_update = mysql_query("UPDATE schoolassess.teacher_remarks
							set promot = '$prom_class', 
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());*/
	}
	else
	{
		$query_insert = mysql_query("insert into schoolassess.teacher_remarks
								(studid, session, housemaster)
								values('$studid','$csession','$house')") or die(mysql_error());
	
	
	}
	
		
	
		//mysql_close($schoolcon);
		
		//move to promotion page
		header("Location: tch_boarder1.php?session=$csession&send=send");
	
?>