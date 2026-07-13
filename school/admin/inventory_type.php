<?php
include_once("../connections/connection.php");	
	
	if(isset($_POST['send']))
	{
		$grp = $_POST['grp'];
		$item  = $_POST['item'];
		$des  = $_POST['descp'];
		
		$event = mysql_query("SELECT * from schoolinfo.inventory_type WHERE item = '$item'") or die(mysql_error());
		
			if (mysql_num_rows($event) == 1)
			{
				echo "Record already exist in the database";
			}
			else
			{
				$in = mysql_query("insert into schoolinfo.inventory_type 
									(ingrp, item, description) 
									values('$grp', '$item','$des')") or die(mysql_error());
			}
	}
	/// get eventory 
	$gt_event = mysql_query("SELECT item, description, t2.groupn from schoolinfo.inventory_type as t1
							left JOIN schoolinfo.inventory_grp as t2 on t2.ingrp = t1.ingrp")  or die(mysql_error());
?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>inventory</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>

</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
	               
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                               <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">INVENTORY TYPE</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter enventory names</td> 
                                                      </tr>
         <form action="" method="post">
           
           <tr>
             <td width="29%" class="gred">Inventory Group</td> <td colspan="2">
               <select name="grp">
        	<option value=""> --- Select Category --- </option>
           <?php
		   		$gt_event1 = mysql_query("SELECT * from schoolinfo.inventory_grp");
				while($qu = mysql_fetch_array($gt_event1))
				{
		   ?>
        	<option value="<?php echo $qu['ingrp'];  ?>" > <?php echo $qu['groupn'];  ?></option>
            <?php
				}
			?>
        </select>
              </td></tr>
              <tr>
             <td width="29%" class="gred">Name of Item</td> <td colspan="2">
               <input type="text" name="item" size="60" required = "required"/>
              </td></tr>
              <tr>
             <td width="29%" class="gred">Description</td> <td colspan="2">
               <input type="text" name="descp" size="60" />
              </td></tr>
           <tr id='bgg'><td></td> <td width="33%"></td> <td width="38%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
         </form>  
         
              <tr  style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
                <td>Inventory Category </td> <td>Item</td>
                <td>Description</td> 
              </tr>
              <?php
			  	$num = 1;
			  	while($qu = mysql_fetch_array($gt_event))
				{
					if($num%2 ==1)
						{
			  ?>
              <tr  style="background-color:#DDD"><td><?php echo $qu['groupn'];  ?> </td> <td><?php echo $qu['item'];  ?> </td>
                <td><?php echo $qu['description'];  ?></td>
              </tr> 
              <?php
						}
						else
						{
			  ?>
              <tr style="background-color:#AAA"><td><?php echo $qu['groupn'];  ?></td> <td> <?php echo $qu['item'];  ?></td>
                <td><?php echo $qu['description'];  ?></td>
              </tr>
                 <?php
						}
						$num++;
				}
				 ?>                        
                                                    </table>
                                                
                                    
                                  </tr>
                      </table>
                              
          </div><!--ends main content -->
                    
                    
                    <div id="footer_top"></div>
                    
         </div>
			
</body>
</html>