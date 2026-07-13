<?php
include_once("../connections/connection.php");	
	$class = $_POST['class'];
	$studid = $_POST['studid'];
	$mid = $_POST['code'];
	$csession = $_POST['session'];
	$quant = $_POST['quant'];
	$unprice = $_POST['unprice'];
	$ttprice = $_POST['ttprice'];
	
	
	$cosub = count($mid);
	$ctstud = count($studid);
	echo $ctstud; 
		
		
		
	for($i = 0; $i < $cosub; $i++ )
	{
		$tt = $ttprice[$i];
		$insub = $mid[$i];
		$qtt = $quant[$i];
		$up = $unprice[$i];
		
		
		//echo $insub ; exit;
	        // insert students into assessment table
		$query_p_duplication = mysql_query("select mid from schoolmt.book_by
											WHERE session = '$csession' and cid = '$class' and mid = '$insub'") or die(mysql_error());
		if(mysql_num_rows($query_p_duplication) >=1)
		{
			echo "Material with code " . $insub . "  has already been added" ."<br/>"; exit;
		}
		else
		{
			
		for($a = 0; $a < $ctstud; $a ++)
		{
			$instud = $studid[$a];
			
	           
	$quassessment = mysql_query("insert into schoolmt.book_by
								(studid, session, cid, mid, bquant, bamount, btotal)
								values('$instud','$csession','$class', '$insub', '$qtt', '$up', '$tt' )") or die(mysql_error());
		}
		}
	
	}

	echo "Students materials added successfully";
	
	function preventDuplication()
	{
		
		
	}

?><?php
	
	mysql_close($schoolcon);
	?>	